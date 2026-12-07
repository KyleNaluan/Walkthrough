import {formatDate} from '../lib/format';
import {useApi} from '../lib/useApi';
import {itemsPassed, recordNumber} from '../status';
import type {InspectionSummary} from '../types';
import classes from './InspectionHistory.module.css';
import {Facts} from './ui/Facts';
import {GradePlacard} from './ui/GradePlacard';
import {Panel} from './ui/Panel';
import {RowLink, RowList} from './ui/RowList';
import {SkeletonRows} from './ui/SkeletonRows';
import {Tag} from './ui/Tag';

function findings(count: number): string {
  if (count === 0) return 'No findings';
  return count === 1 ? '1 finding' : `${count} findings`;
}

/**
 * One inspection, linking to its page with its findings (AC 14.2): its date,
 * whether it is completed (AC 16.4), and once completed its grade (AC 24.6).
 */
function InspectionRow({inspection}: {inspection: InspectionSummary}) {
  const {completedAt, grade} = inspection;
  return (
    <RowLink to={`/inspections/${inspection.id}`}>
      <span className={classes.row}>
        <span className={classes.placard}>
          {completedAt && <GradePlacard grade={grade} />}
        </span>
        <span className={classes.date}>
          {formatDate(completedAt ?? inspection.startedAt)}
        </span>
        <span className={classes.state}>
          {completedAt ? (
            <Tag tone="neutral">Completed</Tag>
          ) : (
            <Tag tone="info">In progress</Tag>
          )}
        </span>
        <span className={classes.record}>
          {recordNumber('INS', inspection.id)}
        </span>
        <span className={classes.meta}>
          <Facts
            items={[
              completedAt && grade && itemsPassed(grade),
              findings(inspection.findingCount),
              `${inspection.inspector.firstName} ${inspection.inspector.lastName}`,
            ]}
          />
        </span>
      </span>
    </RowLink>
  );
}

/**
 * A store's inspections, newest first (story 14). The server sends them
 * only to inspectors and the store's owner (AC 14.3, 14.4).
 */
export function InspectionHistory({storeId}: {storeId: number}) {
  const inspections = useApi<InspectionSummary[]>(
    `/api/stores/${storeId}/inspections`,
  );
  const done = inspections.status === 'done' ? inspections.data : null;

  return (
    <Panel
      title="Inspection history"
      count={done?.length}
      sub={done && done.length > 0 && 'Newest first'}
    >
      {inspections.status === 'loading' && <SkeletonRows rows={2} />}
      {inspections.status === 'error' && (
        <p role="alert" className={classes.failed}>
          {inspections.error.message}
        </p>
      )}
      {done &&
        (done.length === 0 ? (
          <p className={classes.none}>No inspections yet</p>
        ) : (
          <RowList label="Inspections">
            {done.map((inspection) => (
              <InspectionRow key={inspection.id} inspection={inspection} />
            ))}
          </RowList>
        ))}
    </Panel>
  );
}
