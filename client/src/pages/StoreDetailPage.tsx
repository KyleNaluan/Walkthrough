import {Skeleton} from '@mantine/core';
import {useEffect, useRef, useState} from 'react';
import {useNavigate, useParams} from 'react-router';
import {ApiError, apiPost} from '../api';
import {useAuth} from '../auth/useAuth';
import {InspectionHistory} from '../components/InspectionHistory';
import {StoreFindings} from '../components/StoreFindings';
import {StoreHeader} from '../components/StoreHeader';
import {PastSuspensions, SuspensionPanel} from '../components/StoreSuspension';
import {Crumbs} from '../components/ui/Crumbs';
import {Dl} from '../components/ui/Dl';
import {Notice} from '../components/ui/Notice';
import {PageTitle} from '../components/ui/PageTitle';
import {Panel} from '../components/ui/Panel';
import {useApi} from '../lib/useApi';
import {recordNumber} from '../status';
import type {Inspection, Store, User} from '../types';
import classes from './StoreDetailPage.module.css';

/**
 * One store. The server checks access: inspectors open any store (story 2),
 * owners only their own (story 3). Inspectors can start an inspection here
 * (story 5), and both see its open findings, its past inspections (story
 * 14) and any suspension (story 29).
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
    <div data-width="wide">
      <Crumbs
        items={[
          {label: 'Stores', to: '/stores'},
          {label: store.status === 'done' ? store.data.name : 'Store'},
        ]}
      />
      {store.status === 'loading' && (
        <Panel>
          <div role="status" aria-label="Loading" className={classes.loading}>
            <Skeleton width={56} height={56} />
            <div className={classes.loadingText}>
              <Skeleton height={20} width="50%" />
              <Skeleton height={12} width="70%" />
            </div>
          </div>
        </Panel>
      )}
      {store.status === 'error' && (
        <>
          <PageTitle title="Store" />
          <Notice tone="bad" title="The store could not be loaded">
            {store.error.message}
          </Notice>
        </>
      )}
      {store.status === 'done' && user && (
        // Keyed, so a suspension changed here never carries to another store.
        <StoreDetails
          key={store.data.id}
          store={store.data}
          user={user}
          busy={busy}
          error={error}
          onStartInspection={() => startInspection(store.data.id)}
        />
      )}
    </div>
  );
}

/**
 * The loaded store. Its suspension is kept here once suspended or lifted on
 * this page, since the store itself is not loaded again.
 */
function StoreDetails({
  store,
  user,
  busy,
  error,
  onStartInspection,
}: {
  store: Store;
  user: User;
  busy: boolean;
  error: string | null;
  onStartInspection: () => void;
}) {
  const inspector = user.role === 'inspector';
  const [suspension, setSuspension] = useState(store.suspension ?? null);
  // Bumped after a lift, so Past suspensions loads again and shows it.
  const [lifts, setLifts] = useState(0);
  const suspensionPanel = (
    <SuspensionPanel
      storeId={store.id}
      suspension={suspension}
      canChange={inspector}
      onSuspended={setSuspension}
      onLifted={() => {
        setSuspension(null);
        setLifts((n) => n + 1);
      }}
    />
  );
  return (
    <>
      {error && (
        <Notice tone="bad" title="The inspection could not be started">
          {error}
        </Notice>
      )}
      <StoreHeader
        store={store}
        suspended={suspension !== null}
        inspector={inspector}
        busy={busy}
        onStartInspection={onStartInspection}
      />
      {
        // An active suspension goes above everything else.
        suspension && suspensionPanel
      }
      <div className={classes.grid}>
        <div>
          <StoreFindings storeId={store.id} />
          <InspectionHistory storeId={store.id} />
        </div>
        <div>
          {inspector ? (
            <InspectorStoreDetails store={store} />
          ) : (
            <StoreDetailsPanel
              store={store}
              owner={
                store.ownerId === user.id
                  ? `${user.firstName} ${user.lastName}`
                  : null
              }
            />
          )}
          {!suspension && suspensionPanel}
          <PastSuspensions key={lifts} storeId={store.id} />
        </div>
      </div>
    </>
  );
}

/**
 * Only inspectors can list the owners, so the owner's name is looked up
 * here; the row is left out if the list cannot be loaded.
 */
function InspectorStoreDetails({store}: {store: Store}) {
  const owners = useApi<User[]>('/api/users/store-owners');
  const owner =
    owners.status === 'done'
      ? owners.data.find((o) => o.id === store.ownerId)
      : undefined;
  return (
    <StoreDetailsPanel
      store={store}
      owner={owner ? `${owner.firstName} ${owner.lastName}` : null}
    />
  );
}

/** The store's owner and record number; the address is in the header. */
function StoreDetailsPanel({
  store,
  owner,
}: {
  store: Store;
  owner: string | null;
}) {
  return (
    <Panel title="Store details">
      <Dl
        rows={[
          ...(owner ? [['Owner', owner] as [string, string]] : []),
          [
            'Store number',
            <span key="number" className={classes.mono}>
              {recordNumber('S', store.id)}
            </span>,
          ],
        ]}
      />
    </Panel>
  );
}
