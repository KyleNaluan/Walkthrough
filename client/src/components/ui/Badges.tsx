import {Badge} from '@mantine/core';
import {
  IconAlertTriangle,
  IconBan,
  IconClockExclamation,
} from '@tabler/icons-react';
import {
  CHECKLIST_ANSWER,
  GRADE,
  INSPECTION_STATE,
  SEVERITY,
  TICKET_STATUS,
} from '../../status';
import type {ChecklistAnswer, Grade, Severity, TicketStatus} from '../../types';

export function StatusBadge({status}: {status: TicketStatus}) {
  const {label, color} = TICKET_STATUS[status];
  return (
    <Badge color={color} variant="light">
      {label}
    </Badge>
  );
}

export function SeverityBadge({severity}: {severity: Severity}) {
  const {label, color} = SEVERITY[severity];
  return (
    <Badge
      color={color}
      variant={severity === 'high' ? 'filled' : 'outline'}
      leftSection={<IconAlertTriangle size={12} />}
    >
      {label}
    </Badge>
  );
}

export function OverdueBadge() {
  return (
    <Badge
      color="red"
      variant="filled"
      leftSection={<IconClockExclamation size={12} />}
    >
      Overdue
    </Badge>
  );
}

export function AnswerBadge({answer}: {answer: ChecklistAnswer | null}) {
  if (!answer) {
    return (
      <Badge color="gray" variant="outline">
        Not answered
      </Badge>
    );
  }
  const {label, color} = CHECKLIST_ANSWER[answer];
  return (
    <Badge color={color} variant="light">
      {label}
    </Badge>
  );
}

export function InspectionStateBadge({
  completedAt,
}: {
  completedAt: string | null;
}) {
  const {label, color} =
    INSPECTION_STATE[completedAt ? 'completed' : 'in_progress'];
  return (
    <Badge color={color} variant="light">
      {label}
    </Badge>
  );
}

/** A store that is suspended and must stay closed (AC 29.1). */
export function SuspendedBadge() {
  return (
    <Badge color="red" variant="filled" leftSection={<IconBan size={12} />}>
      Suspended
    </Badge>
  );
}

/** An inspection's grade, or "Not graded" (AC 24.5). */
export function GradeBadge({grade}: {grade: Grade | null}) {
  if (!grade) {
    return (
      <Badge color="gray" variant="outline">
        Not graded
      </Badge>
    );
  }
  return (
    <Badge color={GRADE[grade.letter].color} variant="light">
      Grade {grade.letter}
    </Badge>
  );
}
