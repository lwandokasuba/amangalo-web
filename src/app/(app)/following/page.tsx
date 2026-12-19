import type { Metadata } from 'next';
import { FollowingList } from '@/components/home/FollowingList';
import { ButtonLink } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/notice';

export const metadata: Metadata = { title: 'Following', robots: { index: false } };

export default function FollowingPage() {
  return (
    <div className="space-y-4">
      <h1 className="page-title">Following</h1>
      <FollowingList
        title={null}
        empty={(
          <EmptyState title="Not following anything yet" action={<ButtonLink href="/competitions" size="sm">Browse competitions</ButtonLink>}>
            Tap Follow on any league or knockout to keep its scores here. No account needed.
          </EmptyState>
        )}
      />
    </div>
  );
}
