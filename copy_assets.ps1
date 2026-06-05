# Copy Assets Script
# Run this in your PowerShell terminal to move the generated images.

$brainDir = "C:\Users\HP\.gemini\antigravity\brain\c91ee6d5-5bc6-43eb-b997-40ed87f51aa1"
$assetsDir = "d:\my noteshare\src\assets"

if (!(Test-Path $assetsDir)) {
    New-Item -ItemType Directory -Path $assetsDir -Force
}

Copy-Item "$brainDir\student_1_avatar_v2_1775093606084.png" "$assetsDir\student1.png" -Force
Copy-Item "$brainDir\student_2_avatar_v2_1775093623474.png" "$assetsDir\student2.png" -Force
Copy-Item "$brainDir\student_3_avatar_v2_1775093642308.png" "$assetsDir\student3.png" -Force

Write-Host "Success! Assets have been moved to src/assets/"
Write-Host "Please restart your dev server if the error persists."
