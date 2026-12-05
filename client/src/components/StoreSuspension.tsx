import {
  Alert,
  Button,
  Modal,
  SimpleGrid,
  Stack,
  Text,
  Textarea,
} from '@mantine/core';
import {useForm} from '@mantine/form';
import {IconAlertCircle, IconBan, IconLockOpen} from '@tabler/icons-react';
import {useState} from 'react';
import {ApiError, apiPost} from '../api';
import {formatDate} from '../lib/format';
import {useApi} from '../lib/useApi';
import type {StoreSuspension} from '../types';
import {Field} from './ui/Field';
import {Section} from './ui/Section';

const REASON_REQUIRED = 'Reason is required';

// A white header like the body, not the theme's grey page colour.
const modalProps = {
  closeButtonProps: {'aria-label': 'Close'},
  styles: {
    header: {background: 'var(--mantine-color-white)'},
    title: {fontWeight: 700},
  },
  centered: true,
};

/**
 * A store's suspension (story 29). Everyone who can open the store sees an
 * active suspension's reason and date (AC 29.1, 29.5). Inspectors
 * (`canChange`) can suspend the store with a reason, or lift the suspension;
 * the server refuses anyone else (AC 29.5). Lifted suspensions are listed
 * under Past suspensions (AC 29.4).
 */
export function StoreSuspensionSection({
  storeId,
  suspension,
  canChange,
  onChange,
}: {
  storeId: number;
  suspension: StoreSuspension | null;
  canChange: boolean;
  onChange: (suspension: StoreSuspension | null) => void;
}) {
  // Bumped after a lift, so Past suspensions loads again and shows it.
  const [historyVersion, setHistoryVersion] = useState(0);

  return (
    <>
      {(suspension || canChange) && (
        <Section title="Suspension">
          {suspension ? (
            <ActiveSuspension
              storeId={storeId}
              suspension={suspension}
              canChange={canChange}
              onLifted={() => {
                onChange(null);
                setHistoryVersion((v) => v + 1);
              }}
            />
          ) : (
            <SuspendStore storeId={storeId} onSuspended={onChange} />
          )}
        </Section>
      )}
      <PastSuspensions key={historyVersion} storeId={storeId} />
    </>
  );
}

/** The active suspension's reason and date, and Lift for an inspector. */
function ActiveSuspension({
  storeId,
  suspension,
  canChange,
  onLifted,
}: {
  storeId: number;
  suspension: StoreSuspension;
  canChange: boolean;
  onLifted: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function lift() {
    setConfirming(false);
    setBusy(true);
    setError(null);
    try {
      await apiPost(`/api/stores/${storeId}/suspension/lift`, {});
      onLifted();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Could not lift the suspension',
      );
      setBusy(false);
    }
  }

  return (
    <>
      <Text fw={600} c="red.8">
        This store is suspended and must stay closed until it is cleared.
      </Text>
      <Field label="Reason" value={suspension.reason} />
      <Field label="Suspended on" value={formatDate(suspension.suspendedAt)} />
      {canChange && (
        <Button
          variant="default"
          leftSection={<IconLockOpen size={18} />}
          loading={busy}
          onClick={() => setConfirming(true)}
        >
          Lift suspension
        </Button>
      )}
      {error && (
        <Alert color="red" variant="light" icon={<IconAlertCircle size={18} />}>
          {error}
        </Alert>
      )}
      <Modal
        opened={confirming}
        onClose={() => setConfirming(false)}
        title="Lift this suspension?"
        {...modalProps}
      >
        <Text mb="md">
          The store will no longer show as suspended. The suspension and its
          reason stay in the store's record.
        </Text>
        <SimpleGrid cols={2} spacing="sm">
          <Button variant="default" onClick={() => setConfirming(false)}>
            Cancel
          </Button>
          <Button onClick={() => void lift()}>Lift</Button>
        </SimpleGrid>
      </Modal>
    </>
  );
}

/** Suspend store, with a required reason (AC 29.1, 29.2). */
function SuspendStore({
  storeId,
  onSuspended,
}: {
  storeId: number;
  onSuspended: (suspension: StoreSuspension) => void;
}) {
  const [opened, setOpened] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const form = useForm({
    initialValues: {reason: ''},
    // A blank reason is marked and nothing is sent (AC 29.2).
    validate: {
      reason: (value) => (value.trim() === '' ? REASON_REQUIRED : null),
    },
  });

  function close() {
    setOpened(false);
    setError(null);
    form.reset();
  }

  async function handleSubmit({reason}: typeof form.values) {
    setBusy(true);
    setError(null);
    try {
      const suspension = await apiPost<StoreSuspension>(
        `/api/stores/${storeId}/suspension`,
        {reason: reason.trim()},
      );
      close();
      onSuspended(suspension);
    } catch (err) {
      if (err instanceof ApiError && err.fields?.reason) {
        form.setFieldError('reason', err.fields.reason);
      } else {
        setError(
          err instanceof ApiError ? err.message : 'Could not suspend the store',
        );
      }
    }
    setBusy(false);
  }

  return (
    <>
      <Text c="dimmed" fz="sm">
        This store is not suspended.
      </Text>
      <Button
        color="red"
        variant="outline"
        leftSection={<IconBan size={18} />}
        onClick={() => setOpened(true)}
      >
        Suspend store
      </Button>
      <Modal
        opened={opened}
        onClose={close}
        title="Suspend this store?"
        {...modalProps}
      >
        <form onSubmit={form.onSubmit(handleSubmit)} noValidate>
          <Stack>
            <Text>
              The store and its owner will see that it is suspended, with your
              reason.
            </Text>
            <Textarea
              label="Reason"
              withAsterisk
              autosize
              minRows={3}
              data-autofocus
              {...form.getInputProps('reason')}
            />
            {error && (
              <Alert
                color="red"
                variant="light"
                icon={<IconAlertCircle size={18} />}
              >
                {error}
              </Alert>
            )}
            <SimpleGrid cols={2} spacing="sm">
              <Button variant="default" onClick={close}>
                Cancel
              </Button>
              <Button type="submit" color="red" loading={busy}>
                Suspend
              </Button>
            </SimpleGrid>
          </Stack>
        </form>
      </Modal>
    </>
  );
}

/** Lifted suspensions, newest first, with both dates (AC 29.4). */
function PastSuspensions({storeId}: {storeId: number}) {
  const history = useApi<StoreSuspension[]>(
    `/api/stores/${storeId}/suspensions`,
  );
  if (history.status === 'loading') return null;
  if (history.status === 'error') {
    // Not an alert: the store and its active suspension are still shown.
    return (
      <Text c="dimmed" fz="sm" mb="md">
        Could not load past suspensions.
      </Text>
    );
  }
  const lifted = history.data.filter((s) => s.liftedAt !== null);
  if (lifted.length === 0) return null;
  return (
    <Section title="Past suspensions">
      {lifted.map((s) => (
        <div key={s.id}>
          <Text>{s.reason}</Text>
          <Text fz="sm" c="dimmed">
            Suspended {formatDate(s.suspendedAt)} · Lifted{' '}
            {formatDate(s.liftedAt!)}
          </Text>
        </div>
      ))}
    </Section>
  );
}
