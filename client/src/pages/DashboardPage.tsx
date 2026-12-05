import {
  Group,
  Paper,
  SimpleGrid,
  Stack,
  Text,
  UnstyledButton,
} from '@mantine/core';
import {IconChevronRight, IconCircleCheck} from '@tabler/icons-react';
import {Link} from 'react-router';
import {useAuth} from '../auth/useAuth';
import {LoadFailed, Loading} from '../components/ui/LoadState';
import {PageHeader} from '../components/ui/PageHeader';
import {DASHBOARD_COUNTS} from '../lib/dashboard';
import {useApi} from '../lib/useApi';
import type {DashboardCounts} from '../types';

/**
 * The inspector dashboard (story 28): how many fixes wait for review, how
 * many tickets are overdue and how many re-inspections are due, across every
 * store. A count above zero opens the ticket list showing those tickets
 * (AC 28.3). The server refuses store owners too (AC 28.5); this just says so
 * without asking for the counts.
 */
export function DashboardPage() {
  const {user} = useAuth();
  if (user?.role !== 'inspector') return <LoadFailed message="Access denied" />;
  return <InspectorDashboard />;
}

function InspectorDashboard() {
  const counts = useApi<DashboardCounts>('/api/dashboard');
  return (
    <>
      <PageHeader eyebrow="All stores" title="Dashboard" />
      {counts.status === 'loading' && <Loading />}
      {counts.status === 'error' && (
        <LoadFailed message={counts.error.message} />
      )}
      {counts.status === 'done' &&
        (DASHBOARD_COUNTS.every(({field}) => counts.data[field] === 0) ? (
          // AC 28.4
          <Paper p="lg">
            <Stack gap={4} align="center">
              <IconCircleCheck size={28} color="var(--mantine-color-green-7)" />
              <Text ta="center" fw={600}>
                Nothing waiting
              </Text>
              <Text ta="center" c="dimmed" fz="sm">
                No fixes to review, overdue tickets or re-inspections due.
              </Text>
            </Stack>
          </Paper>
        ) : (
          <SimpleGrid cols={{base: 1, sm: 3}} spacing="md">
            {DASHBOARD_COUNTS.map((count) => (
              <CountCard
                key={count.key}
                to={`/tickets?show=${count.key}`}
                value={counts.data[count.field]}
                label={count.label}
                hint={count.hint}
              />
            ))}
          </SimpleGrid>
        ))}
    </>
  );
}

/** One count. Above zero it links to the tickets it counts (AC 28.3). */
function CountCard({
  to,
  value,
  label,
  hint,
}: {
  to: string;
  value: number;
  label: string;
  hint: string;
}) {
  const body = (
    <Group justify="space-between" wrap="nowrap" gap="sm">
      <Stack gap={2} miw={0}>
        <Text fz={32} fw={700} lh={1.1} c={value > 0 ? 'navy.9' : 'dimmed'}>
          {value}
        </Text>
        <Text fw={600}>{label}</Text>
        <Text fz="sm" c="dimmed">
          {hint}
        </Text>
      </Stack>
      {value > 0 && (
        <IconChevronRight
          size={20}
          color="var(--mantine-color-gray-5)"
          style={{flexShrink: 0}}
        />
      )}
    </Group>
  );
  if (value === 0) {
    return <Paper p="md">{body}</Paper>;
  }
  return (
    <Paper p={0}>
      <UnstyledButton component={Link} to={to} p="md" w="100%" h="100%">
        {body}
      </UnstyledButton>
    </Paper>
  );
}
