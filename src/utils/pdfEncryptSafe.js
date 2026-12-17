/**
 * Safe client-side PDF encryption wrapper around @pdfsmaller/pdf-encrypt primitives.
 * Fixes upstream PDFString raw-byte corruption by writing encrypted strings as
 * PDFHexString (<...>), preserving font dictionaries, annotations, and page streams,
 * and disables post-encryption AcroForm appearance regeneration on save.
 */
import {
    PDFDocument,
    PDFName,
    PDFHexString,
    PDFString,
    PDFDict,
    PDFArray,
    PDFRawStream,
    PDFNumber,
    PDFRef
} from 'pdf-lib';
import {
    md5,
    RC4,
    hexToBytes,
    bytesToHex,
    sha256,
    aes256CbcEncryptNoPad,
    aes256EcbEncryptBlock,
    computeHash2B
} from '@pdfsmaller/pdf-encrypt';

const PADDING = new Uint8Array([
    0x28, 0xBF, 0x4E, 0x5E, 0x4E, 0x75, 0x8A, 0x41,
    0x64, 0x00, 0x4E, 0x56, 0xFF, 0xFA, 0x01, 0x08,
    0x2E, 0x2E, 0x00, 0xB6, 0xD0, 0x68, 0x3E, 0x80,
    0x2F, 0x0C, 0xA9, 0xFE, 0x64, 0x53, 0x69, 0x7A
]);

const PERM_FLAGS = {
    PRINT: 0x00000004,
    MODIFY: 0x00000008,
    COPY: 0x00000010,
    ANNOTATE: 0x00000020,
    FILL_FORMS: 0x00000100,
    EXTRACT: 0x00000200,
    ASSEMBLE: 0x00000400,
    PRINT_HIGH_QUALITY: 0x00000800
};

function buildPermissions(options) {
    let P = 0xFFFFF000 | 0x000000C0;
    const allowPrint = options.allowPrinting !== false;
    if (allowPrint) P |= PERM_FLAGS.PRINT;
    if (options.allowModifying !== false) P |= PERM_FLAGS.MODIFY;
    if (options.allowCopying !== false) P |= PERM_FLAGS.COPY;
    if (options.allowAnnotating !== false) P |= PERM_FLAGS.ANNOTATE;
    if (options.allowFillingForms !== false) P |= PERM_FLAGS.FILL_FORMS;
    if (options.allowExtraction !== false) P |= PERM_FLAGS.EXTRACT;
    if (options.allowAssembly !== false) P |= PERM_FLAGS.ASSEMBLE;
    if (allowPrint && options.allowHighQualityPrint !== false) P |= PERM_FLAGS.PRINT_HIGH_QUALITY;
    return P | 0;
}

function randomBytes(n) {
    const bytes = new Uint8Array(n);
    if (globalThis.crypto?.getRandomValues) {
        globalThis.crypto.getRandomValues(bytes);
    } else {
        for (let i = 0; i < n; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    return bytes;
}

function getOrCreateFileId(context) {
    const trailer = context.trailerInfo;
    const idArray = trailer.ID;
    const firstRaw = idArray instanceof PDFArray
        ? idArray.get(0)
        : (Array.isArray(idArray) ? idArray[0] : null);
    const first = firstRaw ? context.lookup(firstRaw) : null;

    let fileId = null;
    if (first && typeof first.asBytes === 'function') {
        const bytes = first.asBytes();
        if (bytes && bytes.length > 0) fileId = bytes;
    } else if (first) {
        const hexStr = first.toString().replace(/^<|>$/g, '');
        if (/^[0-9a-fA-F]+$/.test(hexStr)) fileId = hexToBytes(hexStr);
    }

    if (!fileId) {
        fileId = randomBytes(16);
    }
    const idHexStr = bytesToHex(fileId);
    trailer.ID = [PDFHexString.of(idHexStr), PDFHexString.of(idHexStr)];
    return fileId;
}

// ---------- RC4 (V=2, R=3) ----------
function padPassword(password) {
    const pwdBytes = new TextEncoder().encode(password);
    const padded = new Uint8Array(32);
    if (pwdBytes.length >= 32) {
        padded.set(pwdBytes.slice(0, 32));
    } else {
        padded.set(pwdBytes);
        padded.set(PADDING.slice(0, 32 - pwdBytes.length), pwdBytes.length);
    }
    return padded;
}

function computeEncryptionKeyRC4(userPassword, ownerKey, permissions, fileId) {
    const paddedPwd = padPassword(userPassword);
    const hashInput = new Uint8Array(paddedPwd.length + ownerKey.length + 4 + fileId.length);
    let offset = 0;
    hashInput.set(paddedPwd, offset); offset += paddedPwd.length;
    hashInput.set(ownerKey, offset); offset += ownerKey.length;
    hashInput[offset++] = permissions & 0xFF;
    hashInput[offset++] = (permissions >> 8) & 0xFF;
    hashInput[offset++] = (permissions >> 16) & 0xFF;
    hashInput[offset++] = (permissions >> 24) & 0xFF;
    hashInput.set(fileId, offset);
    let hash = md5(hashInput);
    for (let i = 0; i < 50; i++) hash = md5(hash.slice(0, 16));
    return hash.slice(0, 16);
}

function computeOwnerKeyRC4(ownerPassword, userPassword) {
    const paddedOwner = padPassword(ownerPassword || userPassword);
    let hash = md5(paddedOwner);
    for (let i = 0; i < 50; i++) hash = md5(hash);
    const paddedUser = padPassword(userPassword);
    let result = new Uint8Array(paddedUser);
    for (let i = 0; i < 20; i++) {
        const key = new Uint8Array(hash.length);
        for (let j = 0; j < hash.length; j++) key[j] = hash[j] ^ i;
        result = new RC4(key.slice(0, 16)).process(result);
    }
    return result;
}

function computeUserKeyRC4(encryptionKey, fileId) {
    const hashInput = new Uint8Array(PADDING.length + fileId.length);
    hashInput.set(PADDING);
    hashInput.set(fileId, PADDING.length);
    const hash = md5(hashInput);
    let result = new RC4(encryptionKey).process(hash);
    for (let i = 1; i <= 19; i++) {
        const key = new Uint8Array(encryptionKey.length);
        for (let j = 0; j < encryptionKey.length; j++) key[j] = encryptionKey[j] ^ i;
        result = new RC4(key).process(result);
    }
    const finalResult = new Uint8Array(32);
    finalResult.set(result);
    finalResult.set(PADDING.slice(0, 16), 16);
    return finalResult;
}

function encryptObjectRC4(data, objectNum, generationNum, encryptionKey) {
    const keyInput = new Uint8Array(encryptionKey.length + 5);
    keyInput.set(encryptionKey);
    keyInput[encryptionKey.length] = objectNum & 0xFF;
    keyInput[encryptionKey.length + 1] = (objectNum >> 8) & 0xFF;
    keyInput[encryptionKey.length + 2] = (objectNum >> 16) & 0xFF;
    keyInput[encryptionKey.length + 3] = generationNum & 0xFF;
    keyInput[encryptionKey.length + 4] = (generationNum >> 8) & 0xFF;
    const objectKey = md5(keyInput);
    return new RC4(objectKey.slice(0, Math.min(encryptionKey.length + 5, 16))).process(data);
}

// ---------- AES-256 (V=5, R=6) ----------
function saslPrepPassword(password) {
    const bytes = new TextEncoder().encode(password);
    return bytes.length > 127 ? bytes.slice(0, 127) : bytes;
}

async function computeUandUE(password, fileKey) {
    const validationSalt = randomBytes(8);
    const keySalt = randomBytes(8);
    const hash = await computeHash2B(password, validationSalt, new Uint8Array(0));
    const U = new Uint8Array(48);
    U.set(hash, 0);
    U.set(validationSalt, 32);
    U.set(keySalt, 40);
    const ueKey = await computeHash2B(password, keySalt, new Uint8Array(0));
    const UE = await aes256CbcEncryptNoPad(fileKey, ueKey, new Uint8Array(16));
    return { U, UE };
}

async function computeOandOE(password, fileKey, U) {
    const validationSalt = randomBytes(8);
    const keySalt = randomBytes(8);
    const hash = await computeHash2B(password, validationSalt, U);
    const O = new Uint8Array(48);
    O.set(hash, 0);
    O.set(validationSalt, 32);
    O.set(keySalt, 40);
    const oeKey = await computeHash2B(password, keySalt, U);
    const OE = await aes256CbcEncryptNoPad(fileKey, oeKey, new Uint8Array(16));
    return { O, OE };
}

async function computePerms(permissions, fileKey, encryptMetadata) {
    const block = new Uint8Array(16);
    block[0] = permissions & 0xFF;
    block[1] = (permissions >> 8) & 0xFF;
    block[2] = (permissions >> 16) & 0xFF;
    block[3] = (permissions >> 24) & 0xFF;
    block[4] = 0xFF;
    block[5] = 0xFF;
    block[6] = 0xFF;
    block[7] = 0xFF;
    block[8] = encryptMetadata ? 0x54 : 0x46;
    block[9] = 0x61;
    block[10] = 0x64;
    block[11] = 0x62;
    const rand = randomBytes(4);
    block.set(rand, 12);
    return aes256EcbEncryptBlock(block, fileKey);
}

async function encryptObjectAES256(data, cryptoKey) {
    const iv = randomBytes(16);
    const encrypted = new Uint8Array(await globalThis.crypto.subtle.encrypt(
        { name: 'AES-CBC', iv },
        cryptoKey,
        data
    ));
    const result = new Uint8Array(16 + encrypted.length);
    result.set(iv, 0);
    result.set(encrypted, 16);
    return result;
}

const SKIP_DICT_KEYS = new Set(['/Length', '/Filter', '/DecodeParms']);

async function encryptNodeStrings(obj, transformBytes) {
    if (!obj) return obj;

    // Convert both PDFString & PDFHexString to PDFHexString(<hex>) so raw encrypted
    // bytes containing '(', ')', '\', or '\r' never corrupt PDF literal string parsing.
    if (obj instanceof PDFString || obj instanceof PDFHexString) {
        const encrypted = await transformBytes(obj.asBytes());
        return PDFHexString.of(bytesToHex(encrypted));
    }

    if (obj instanceof PDFDict) {
        for (const [key, value] of obj.entries()) {
            const keyName = typeof key.asString === 'function' ? key.asString() : key.toString();
            if (SKIP_DICT_KEYS.has(keyName) || value instanceof PDFRef) continue;
            const updated = await encryptNodeStrings(value, transformBytes);
            if (updated && updated !== value) {
                obj.set(key, updated);
            }
        }
        return obj;
    }

    if (obj instanceof PDFArray) {
        const items = obj.asArray();
        for (let i = 0; i < items.length; i++) {
            const element = items[i];
            if (element instanceof PDFRef) continue;
            const updated = await encryptNodeStrings(element, transformBytes);
            if (updated && updated !== element) {
                obj.set(i, updated);
            }
        }
        return obj;
    }

    return obj;
}

function shouldSkipIndirectObject(obj) {
    if (obj instanceof PDFDict) {
        const filter = obj.get(PDFName.of('Filter'));
        if (filter && typeof filter.asString === 'function' && filter.asString() === '/Standard') {
            return true;
        }
    }
    if (obj instanceof PDFRawStream && obj.dict) {
        const type = obj.dict.get(PDFName.of('Type'));
        const typeName = type ? type.toString() : '';
        if (typeName === '/XRef' || typeName === '/Sig' || typeName === '/ObjStm') {
            return true;
        }
    }
    return false;
}

async function encryptObjectAES128(data, objNum, genNum, encryptionKey) {
    const keyInput = new Uint8Array(encryptionKey.length + 9);
    keyInput.set(encryptionKey, 0);
    keyInput[encryptionKey.length] = objNum & 0xFF;
    keyInput[encryptionKey.length + 1] = (objNum >> 8) & 0xFF;
    keyInput[encryptionKey.length + 2] = (objNum >> 16) & 0xFF;
    keyInput[encryptionKey.length + 3] = genNum & 0xFF;
    keyInput[encryptionKey.length + 4] = (genNum >> 8) & 0xFF;
    // Standard PDF 1.6 "sAlT" suffix for AESV2 object keys
    keyInput[encryptionKey.length + 5] = 0x73;
    keyInput[encryptionKey.length + 6] = 0x41;
    keyInput[encryptionKey.length + 7] = 0x6C;
    keyInput[encryptionKey.length + 8] = 0x54;

    const objectKey = md5(keyInput).slice(0, 16);
    const cryptoKey = await globalThis.crypto.subtle.importKey('raw', objectKey, 'AES-CBC', false, ['encrypt']);
    const iv = randomBytes(16);
    const encrypted = new Uint8Array(await globalThis.crypto.subtle.encrypt(
        { name: 'AES-CBC', iv },
        cryptoKey,
        data
    ));
    const result = new Uint8Array(16 + encrypted.length);
    result.set(iv, 0);
    result.set(encrypted, 16);
    return result;
}

export async function encryptPdfSafe(pdfBytes, userPassword, options = {}) {
    const requestedAlgo = options.algorithm || 'RC4';
    const hasWebCrypto = Boolean(globalThis.crypto?.subtle);
    const downgradedToRc4 = (requestedAlgo === 'AES-256' || requestedAlgo === 'AES-128') && !hasWebCrypto;
    const effectiveAlgo = downgradedToRc4
        ? 'RC4'
        : requestedAlgo;
    if (downgradedToRc4 && typeof options.onFallback === 'function') {
        options.onFallback({
            requestedAlgorithm: requestedAlgo,
            effectiveAlgorithm: effectiveAlgo,
            reason: 'AES encryption requires Web Crypto (crypto.subtle); fell back to RC4 128-bit.'
        });
    }
    const ownerPassword = options.ownerPassword || userPassword;

    const pdfDoc = await PDFDocument.load(pdfBytes, {
        ignoreEncryption: true,
        updateMetadata: false
    });
    const context = pdfDoc.context;
    const permissions = buildPermissions(options);
    const fileId = getOrCreateFileId(context);

    if (effectiveAlgo === 'AES-256') {
        // Warm WebCrypto check using SHA-256
        await sha256(new Uint8Array(1));
        const fileKey = randomBytes(32);
        const userPwdBytes = saslPrepPassword(userPassword);
        const ownerPwdBytes = saslPrepPassword(ownerPassword);

        const { U, UE } = await computeUandUE(userPwdBytes, fileKey);
        const { O, OE } = await computeOandOE(ownerPwdBytes, fileKey, U);
        const Perms = await computePerms(permissions, fileKey, true);
        const cryptoKey = await globalThis.crypto.subtle.importKey('raw', fileKey, 'AES-CBC', false, ['encrypt']);

        for (const [ref, obj] of context.enumerateIndirectObjects()) {
            if (shouldSkipIndirectObject(obj)) continue;
            if (obj instanceof PDFRawStream) {
                obj.contents = await encryptObjectAES256(obj.contents, cryptoKey);
                if (obj.dict) {
                    await encryptNodeStrings(obj.dict, (b) => encryptObjectAES256(b, cryptoKey));
                }
            } else {
                const updated = await encryptNodeStrings(obj, (b) => encryptObjectAES256(b, cryptoKey));
                if (updated && updated !== obj) {
                    context.assign(ref, updated);
                }
            }
        }

        const stdCF = context.obj({
            Type: PDFName.of('CryptFilter'),
            CFM: PDFName.of('AESV3'),
            Length: PDFNumber.of(32),
            AuthEvent: PDFName.of('DocOpen')
        });
        const cfDict = context.obj({});
        cfDict.set(PDFName.of('StdCF'), stdCF);

        const encryptDict = context.obj({
            Filter: PDFName.of('Standard'),
            V: PDFNumber.of(5),
            R: PDFNumber.of(6),
            Length: PDFNumber.of(256),
            P: PDFNumber.of(permissions),
            O: PDFHexString.of(bytesToHex(O)),
            U: PDFHexString.of(bytesToHex(U)),
            OE: PDFHexString.of(bytesToHex(OE)),
            UE: PDFHexString.of(bytesToHex(UE)),
            Perms: PDFHexString.of(bytesToHex(Perms)),
            StmF: PDFName.of('StdCF'),
            StrF: PDFName.of('StdCF'),
            CF: cfDict
        });
        encryptDict.set(PDFName.of('EncryptMetadata'), context.obj(true));
        context.trailerInfo.Encrypt = context.register(encryptDict);
    } else if (effectiveAlgo === 'AES-128') {
        const ownerKey = computeOwnerKeyRC4(ownerPassword, userPassword);
        const encryptionKey = computeEncryptionKeyRC4(userPassword, ownerKey, permissions, fileId);
        const userKey = computeUserKeyRC4(encryptionKey, fileId);

        for (const [ref, obj] of context.enumerateIndirectObjects()) {
            if (shouldSkipIndirectObject(obj)) continue;
            const objNum = ref.objectNumber;
            const genNum = ref.generationNumber || 0;
            const aesTransform = (b) => encryptObjectAES128(b, objNum, genNum, encryptionKey);

            if (obj instanceof PDFRawStream) {
                obj.contents = await aesTransform(obj.contents);
                if (obj.dict) {
                    await encryptNodeStrings(obj.dict, aesTransform);
                }
            } else {
                const updated = await encryptNodeStrings(obj, aesTransform);
                if (updated && updated !== obj) {
                    context.assign(ref, updated);
                }
            }
        }

        const stdCF = context.obj({
            CFM: PDFName.of('AESV2'),
            Length: PDFNumber.of(16),
            AuthEvent: PDFName.of('DocOpen')
        });
        const cfDict = context.obj({});
        cfDict.set(PDFName.of('StdCF'), stdCF);

        const encryptDict = context.obj({
            Filter: PDFName.of('Standard'),
            V: PDFNumber.of(4),
            R: PDFNumber.of(4),
            Length: PDFNumber.of(128),
            P: PDFNumber.of(permissions),
            O: PDFHexString.of(bytesToHex(ownerKey)),
            U: PDFHexString.of(bytesToHex(userKey)),
            StmF: PDFName.of('StdCF'),
            StrF: PDFName.of('StdCF'),
            CF: cfDict
        });
        context.trailerInfo.Encrypt = context.register(encryptDict);
    } else {
        const ownerKey = computeOwnerKeyRC4(ownerPassword, userPassword);
        const encryptionKey = computeEncryptionKeyRC4(userPassword, ownerKey, permissions, fileId);
        const userKey = computeUserKeyRC4(encryptionKey, fileId);

        for (const [ref, obj] of context.enumerateIndirectObjects()) {
            if (shouldSkipIndirectObject(obj)) continue;
            const objNum = ref.objectNumber;
            const genNum = ref.generationNumber || 0;
            const rc4Transform = (b) => encryptObjectRC4(b, objNum, genNum, encryptionKey);

            if (obj instanceof PDFRawStream) {
                obj.contents = rc4Transform(obj.contents);
                if (obj.dict) {
                    await encryptNodeStrings(obj.dict, rc4Transform);
                }
            } else {
                const updated = await encryptNodeStrings(obj, rc4Transform);
                if (updated && updated !== obj) {
                    context.assign(ref, updated);
                }
            }
        }

        const encryptDict = context.obj({
            Filter: PDFName.of('Standard'),
            V: PDFNumber.of(2),
            R: PDFNumber.of(3),
            Length: PDFNumber.of(128),
            P: PDFNumber.of(permissions),
            O: PDFHexString.of(bytesToHex(ownerKey)),
            U: PDFHexString.of(bytesToHex(userKey))
        });
        context.trailerInfo.Encrypt = context.register(encryptDict);
    }

    return pdfDoc.save({
        useObjectStreams: false,
        updateFieldAppearances: false,
        addDefaultPage: false
    });
}
