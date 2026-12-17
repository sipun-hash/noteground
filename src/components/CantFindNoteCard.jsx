import React from 'react';
import { Coins, Sparkles, Target } from 'lucide-react';
import GridActionCard from './GridActionCard';

const CantFindNoteCard = ({ compact = true, searchQuery = '', style = {} }) => {
    return (
        <GridActionCard
            to="/bounties"
            linkState={searchQuery ? { prefilledTitle: searchQuery } : undefined}
            compact={compact}
            style={style}
            badgeLabel="REQUEST NOTE"
            badgeBg="rgba(124, 58, 237, 0.1)"
            badgeColor="#6d28d9"
            badgeBorder="rgba(124, 58, 237, 0.18)"
            headerRightIcon={Coins}
            headerRightColor="#d97706"
            headerRightBg="rgba(245, 158, 11, 0.12)"
            headerRightTitle="Bounty Reward"
            title="Can't find a note?"
            subtitle="Ask classmates with a bounty"
            footerIcon={Sparkles}
            footerLabel="Bounties"
            ctaLabel="Request"
            ctaGradient="linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%)"
            ctaShadow="0 4px 10px rgba(124, 58, 237, 0.24)"
            wellGradient="linear-gradient(135deg, #f5f3ff 0%, #ede9fe 52%, #eef2ff 100%)"
            wellBorder="rgba(124, 58, 237, 0.16)"
            wellShadow="inset 0 4px 10px rgba(124, 58, 237, 0.09), inset 0 -4px 10px rgba(255, 255, 255, 0.85)"
            previewBadgeText="Bounty"
            previewBadgeColor="#6d28d9"
            previewBadgeBg="rgba(124, 58, 237, 0.1)"
            previewIcon={Target}
            previewIconColor="#7c3aed"
            previewChipText="+Reward"
        />
    );
};

export default CantFindNoteCard;
