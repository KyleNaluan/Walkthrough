import {Button, FileInput, Group, Radio, Textarea} from '@mantine/core';
import {DateInput} from '@mantine/dates';
import {useForm} from '@mantine/form';
import {IconCalendar, IconPhoto} from '@tabler/icons-react';
import {useState} from 'react';
import {ApiError, apiUpload} from '../api';
import {resizeImage} from '../lib/resizeImage';
import {parseDate, today} from '../lib/today';
import {SEVERITY} from '../status';
import type {Severity, Ticket} from '../types';
import classes from './FindingForm.module.css';

// The server's limit; Vercel refuses a body over about 4.5 MB on its own.
const MAX_PHOTO_BYTES = 4 * 1024 * 1024;

interface FindingValues {
  description: string;
  severity: Severity | '';
  deadline: string | null;
  photo: File | null;
}

/**
 * Records a finding on an inspection; the server opens a ticket for it
 * (story 6). A missing field is marked and nothing is sent.
 */
export function FindingForm({
  inspectionId,
  onSaved,
}: {
  inspectionId: number;
  onSaved: (ticket: Ticket) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const form = useForm<FindingValues>({
    initialValues: {description: '', severity: '', deadline: null, photo: null},
    validate: {
      description: (value) =>
        value.trim() === '' ? 'Description is required' : null,
      severity: (value) => (value ? null : 'Severity is required'),
      deadline: (value) => {
        if (!value) return 'Deadline is required';
        return value < today() ? 'Deadline cannot be in the past' : null;
      },
      photo: (value) => (value ? null : 'A photo is required'),
    },
    onValuesChange: () => setError(null),
  });

  async function handleSubmit(values: FindingValues) {
    setBusy(true);
    setError(null);
    const photo = await resizeImage(values.photo!);
    if (photo.size > MAX_PHOTO_BYTES) {
      form.setFieldError('photo', 'Photo is too large');
      setBusy(false);
      return;
    }
    const body = new FormData();
    body.append('description', values.description);
    body.append('severity', values.severity);
    body.append('deadline', values.deadline!);
    body.append('photo', photo);
    try {
      onSaved(
        await apiUpload<Ticket>(
          `/api/inspections/${inspectionId}/tickets`,
          body,
        ),
      );
      form.reset();
    } catch (err) {
      if (err instanceof ApiError && err.fields) {
        form.setErrors(err.fields);
      } else {
        setError(
          err instanceof ApiError ? err.message : 'Could not save the finding',
        );
      }
    }
    setBusy(false);
  }

  return (
    <form
      className={classes.form}
      onSubmit={form.onSubmit(handleSubmit)}
      noValidate
    >
      <Textarea
        label="Description"
        withAsterisk
        rows={3}
        disabled={busy}
        {...form.getInputProps('description')}
      />
      <Radio.Group
        label="Severity"
        withAsterisk
        disabled={busy}
        {...form.getInputProps('severity')}
      >
        <Group gap="lg">
          {Object.entries(SEVERITY).map(([value, {label}]) => (
            <Radio key={value} value={value} label={label} />
          ))}
        </Group>
      </Radio.Group>
      <div className={classes.pair}>
        <DateInput
          label="Deadline"
          valueFormat="YYYY-MM-DD"
          placeholder="YYYY-MM-DD"
          dateParser={parseDate}
          leftSection={<IconCalendar size={18} aria-hidden />}
          withAsterisk
          disabled={busy}
          {...form.getInputProps('deadline')}
        />
        <FileInput
          label="Photo"
          placeholder="Choose a JPEG or PNG"
          accept="image/jpeg,image/png"
          leftSection={<IconPhoto size={18} aria-hidden />}
          withAsterisk
          disabled={busy}
          {...form.getInputProps('photo')}
        />
      </div>
      {error && (
        <p role="alert" className={classes.error}>
          {error}
        </p>
      )}
      <div className={classes.actions}>
        <Button type="submit" loading={busy}>
          Save finding
        </Button>
      </div>
    </form>
  );
}
