'use client';

import dynamic from 'next/dynamic';

/** Organizer/player-only control: its sheet code loads after the page, not with it. */
export const ScoreButton = dynamic(() => import('./ScoreSheet').then((m) => m.ScoreButton), { ssr: false });
