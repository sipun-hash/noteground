import React from 'react';
import { UploadCloud, Zap, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useConfig } from '../context/ConfigContext';
import GridActionCard from './GridActionCard';

const SuggestUploadNoteCard = ({ compact = true, style = {} }) => {
    const { currentUser } = useAuth();
    const { creditsPerUpload } = useConfig();
    const rewardCredits = creditsPerUpload || 5;

    return (
        <GridActionCard
            to={currentUser ? '/upload' : '/login'}
            compact={compact}
            style={style}
            badgeLabel="UPLOAD NOTE"
            badgeBg="rgba(5, 150, 105, 0.1)"
            badgeColor="#047857"
            badgeBorder="rgba(16, 185, 129, 0.2)"
            headerRightIcon={Zap}
            headerRightColor="#059669"
            headerRightBg="rgba(16, 185, 129, 0.12)"
            headerRightTitle={`Earn +${rewardCredits} Credits`}
            title="Have class notes?"
            subtitle={`Share PDF & earn +${rewardCredits} credits`}
            footerIcon={Sparkles}
            footerLabel={`+${rewardCredits} Credits`}
            ctaLabel="Upload"
            ctaGradient="linear-gradient(135deg, #10b981 0%, #059669 100%)"
            ctaShadow="0 4px 10px rgba(5, 150, 105, 0.24)"
            wellGradient="linear-gradient(135deg, #ecfdf5 0%, #d1fae5 52%, #e6fffa 100%)"
            wellBorder="rgba(16, 185, 129, 0.18)"
            wellShadow="inset 0 4px 10px rgba(5, 150, 105, 0.09), inset 0 -4px 10px rgba(255, 255, 255, 0.85)"
            previewBadgeText="PDF Share"
            previewBadgeColor="#047857"
            previewBadgeBg="rgba(16, 185, 129, 0.12)"
            previewIcon={UploadCloud}
            previewIconColor="#059669"
            previewChipText={`+${rewardCredits}⚡`}
        />
    );
};

export default SuggestUploadNoteCard;
