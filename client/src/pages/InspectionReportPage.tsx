import {Alert, Anchor, Button, Group, Stack, Text, Title} from '@mantine/core';
import {IconArrowLeft, IconPrinter} from '@tabler/icons-react';
import {Link, useParams} from 'react-router';
import {LoadFailed, Loading} from '../components/ui/LoadState';
import {formatDate} from '../lib/format';
import {useApi} from '../lib/useApi';
import {
  CHECKLIST_ANSWER,
  SEVERITY,
  TICKET_STATUS,
  itemsPassed,
  recordNumber,
} from '../status';
import type {ChecklistEntry, InspectionDetail} from '../types';

// The viewer's own time zone, like the inspection page, e.g. "Oct 14, 2026,
// 9:05 AM".
const timeFormat = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

/**
 * Print rules (AC 25.2). The page has no app header, and the toolbar is
 * hidden on paper. Tables have fixed column widths that add up to the width
 * of a Letter page and wrap long words, so nothing is cut off; a row never
 * splits across pages, and a table's header repeats on each page.
 */
const css = `
.report { max-width: 7.5in; margin: 0 auto; padding: 16px; color: #111;
  background: #fff; font-size: 13px; }
.report table { width: 100%; table-layout: fixed; border-collapse: collapse;
  margin-bottom: 16px; }
.report th, .report td { border: 1px solid #bbb; padding: 4px 6px;
  text-align: left; vertical-align: top; overflow-wrap: anywhere; }
.report th { background: #f1f3f5; }
.report thead { display: table-header-group; }
.report tr { break-inside: avoid; }
@media print {
  @page { size: letter; margin: 0.5in; }
  html, body { background: #fff !important; }
  .no-print { display: none !important; }
  .report { padding: 0; max-width: none; }
}
`;

/** A table with fixed column widths; with no `head`, each row's first cell
 * labels the row. */
function ReportTable({
  label,
  widths,
  head,
  rows,
}: {
  label: string;
  widths: string[];
  head?: string[];
  rows: string[][];
}) {
  return (
    <table aria-label={label}>
      <colgroup>
        {widths.map((width, i) => (
          <col key={i} style={{width}} />
        ))}
      </colgroup>
      {head && (
        <thead>
          <tr>
            {head.map((cell) => (
              <th key={cell} scope="col">
                {cell}
              </th>
            ))}
          </tr>
        </thead>
      )}
      <tbody>
        {rows.map((row, r) => (
          <tr key={r}>
            {row.map((cell, c) =>
              !head && c === 0 ? (
                <th key={c} scope="row">
                  {cell}
                </th>
              ) : (
                <td key={c}>{cell}</td>
              ),
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Report({
  inspection,
  checklist,
}: {
  inspection: InspectionDetail;
  checklist: ChecklistEntry[];
}) {
  // The grade the server works out for story 24, as the inspection page
  // shows it.
  const {grade} = inspection;
  const details: string[][] = [
    ['Store', inspection.store.name],
    ['Address', inspection.store.address],
    [
      'Inspector',
      `${inspection.inspector.firstName} ${inspection.inspector.lastName}`,
    ],
    ['Started', timeFormat.format(new Date(inspection.startedAt))],
    ['Completed', timeFormat.format(new Date(inspection.completedAt!))],
    ['Grade', grade ? `${grade.letter} · ${itemsPassed(grade)}` : 'Not graded'],
  ];

  return (
    <>
      <Stack gap={2} mb="md">
        <Text fz="xs" tt="uppercase" fw={600} lts={0.5}>
          Inspection report · {recordNumber('INS', inspection.id)}
        </Text>
        <Title order={1} fz={24}>
          {inspection.store.name}
        </Title>
      </Stack>
      <ReportTable
        label="Inspection details"
        widths={['25%', '75%']}
        rows={details}
      />
      <Title order={2} fz={16} mb={6}>
        Checklist
      </Title>
      <ReportTable
        label="Checklist"
        widths={['8%', '62%', '14%', '16%']}
        head={['#', 'Item', 'Answer', 'Finding']}
        rows={checklist.map((item, i) => [
          String(i + 1),
          item.text,
          item.answer ? CHECKLIST_ANSWER[item.answer].label : 'Not answered',
          item.ticketId ? recordNumber('T', item.ticketId) : '',
        ])}
      />
      <Title order={2} fz={16} mb={6}>
        Findings
      </Title>
      {inspection.tickets.length === 0 ? (
        <Text mb="md">No findings were recorded.</Text>
      ) : (
        <ReportTable
          label="Findings"
          widths={['13%', '45%', '12%', '15%', '15%']}
          head={['Record', 'Description', 'Severity', 'Deadline', 'Status']}
          rows={inspection.tickets.map((ticket) => [
            recordNumber('T', ticket.id),
            ticket.description,
            SEVERITY[ticket.severity].label,
            formatDate(ticket.deadline),
            TICKET_STATUS[ticket.status].label,
          ])}
        />
      )}
    </>
  );
}

/**
 * A completed inspection on one printable page (story 25): the store, dates,
 * inspector, grade, every checklist answer and each finding. It loads the
 * same data as the inspection page, so an owner can open it only for their
 * own stores (AC 25.3); an inspection in progress has no report (AC 25.4).
 */
export function InspectionReportPage() {
  const {inspectionId} = useParams();
  const inspection = useApi<InspectionDetail>(
    `/api/inspections/${inspectionId}`,
  );
  const completed =
    inspection.status === 'done' && Boolean(inspection.data.completedAt);
  const checklist = useApi<ChecklistEntry[]>(
    `/api/inspections/${inspectionId}/checklist`,
  );

  return (
    <div className="report">
      <style>{css}</style>
      <Group className="no-print" justify="space-between" mb="md">
        <Anchor component={Link} to={`/inspections/${inspectionId}`} fz="sm">
          <Group gap={4} component="span">
            <IconArrowLeft size={16} />
            Back to inspection
          </Group>
        </Anchor>
        {completed && checklist.status === 'done' && (
          <Button
            leftSection={<IconPrinter size={18} />}
            onClick={() => window.print()}
          >
            Print
          </Button>
        )}
      </Group>
      {(inspection.status === 'loading' ||
        (completed && checklist.status === 'loading')) && <Loading />}
      {inspection.status === 'error' && (
        <LoadFailed message={inspection.error.message} />
      )}
      {inspection.status === 'done' && !completed && (
        <Alert color="gray" variant="light">
          This inspection is still in progress, so it has no report yet.
        </Alert>
      )}
      {completed && checklist.status === 'error' && (
        <LoadFailed message={checklist.error.message} />
      )}
      {completed && checklist.status === 'done' && (
        <Report inspection={inspection.data} checklist={checklist.data} />
      )}
    </div>
  );
}
