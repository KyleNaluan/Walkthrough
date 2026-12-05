import {Alert, Button} from '@mantine/core';
import {IconAlertCircle} from '@tabler/icons-react';
import {useEffect, useRef, useState} from 'react';
import {useNavigate, useParams} from 'react-router';
import {ApiError, apiPost} from '../api';
import {useAuth} from '../auth/useAuth';
import {InspectionHistory} from '../components/InspectionHistory';
import {StoreSummaryCard} from '../components/StoreSummaryCard';
import {StoreSuspensionSection} from '../components/StoreSuspension';
import {SuspendedBadge} from '../components/ui/Badges';
import {BackLink} from '../components/ui/BackLink';
import {Field} from '../components/ui/Field';
import {LoadFailed, Loading} from '../components/ui/LoadState';
import {PageHeader} from '../components/ui/PageHeader';
import {Section} from '../components/ui/Section';
import {useApi} from '../lib/useApi';
import {recordNumber} from '../status';
import type {Inspection, Store} from '../types';

/**
 * One store. The server checks access: inspectors open any store (story 2),
 * owners only their own (story 3). Inspectors can start an inspection here
 * (story 5), and both see its past inspections (story 14) and any
 * suspension (story 29).
 */
export function StoreDetailPage() {
  const {storeId} = useParams();
  const {user} = useAuth();
  const navigate = useNavigate();
  const store = useApi<Store>(`/api/stores/${storeId}`);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Leaving the page while the request is out must not open the inspection.
  const active = useRef(true);

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);

  async function startInspection(id: number) {
    setBusy(true);
    setError(null);
    try {
      const inspection = await apiPost<Inspection>(
        `/api/stores/${id}/inspections`,
        {},
      );
      if (active.current) navigate(`/inspections/${inspection.id}`);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Could not start the inspection',
      );
      setBusy(false);
    }
  }

  return (
    <>
      <BackLink to="/stores" label="Back to stores" />
      {store.status === 'loading' && <Loading />}
      {store.status === 'error' && (
        <>
          <PageHeader title="Store" />
          <LoadFailed message={store.error.message} />
        </>
      )}
      {store.status === 'done' && (
        // Keyed, so a suspension changed here never carries to another store.
        <StoreDetails
          key={store.data.id}
          store={store.data}
          inspector={user?.role === 'inspector'}
          busy={busy}
          error={error}
          onStartInspection={() => startInspection(store.data.id)}
        />
      )}
    </>
  );
}

/**
 * The loaded store. Its suspension is kept here once suspended or lifted on
 * this page, since the store itself is not loaded again.
 */
function StoreDetails({
  store,
  inspector,
  busy,
  error,
  onStartInspection,
}: {
  store: Store;
  inspector: boolean;
  busy: boolean;
  error: string | null;
  onStartInspection: () => void;
}) {
  const [suspension, setSuspension] = useState(store.suspension ?? null);
  return (
    <>
      <PageHeader
        eyebrow={recordNumber('S', store.id)}
        title={store.name}
        actions={
          (suspension || inspector) && (
            <>
              {suspension && <SuspendedBadge />}
              {
                // The server refuses owners too (AC 5.2).
                inspector && (
                  <Button loading={busy} onClick={onStartInspection}>
                    Start inspection
                  </Button>
                )
              }
            </>
          )
        }
      />
      {error && (
        <Alert
          color="red"
          variant="light"
          icon={<IconAlertCircle size={18} />}
          mb="md"
        >
          {error}
        </Alert>
      )}
      <Section title="Store details">
        <Field label="Name" value={store.name} />
        <Field label="Address" value={store.address} />
      </Section>
      <StoreSuspensionSection
        storeId={store.id}
        suspension={suspension}
        canChange={inspector}
        onChange={setSuspension}
      />
      <StoreSummaryCard storeId={store.id} />
      <InspectionHistory storeId={store.id} />
    </>
  );
}
