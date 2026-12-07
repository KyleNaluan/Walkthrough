import {Button, PasswordInput, TextInput} from '@mantine/core';
import {useForm} from '@mantine/form';
import {IconClockHour4} from '@tabler/icons-react';
import {useState} from 'react';
import {Navigate, useLocation, useNavigate} from 'react-router';
import {ApiError} from '../api';
import {SESSION_EXPIRED_MESSAGE} from '../auth/idleTimeout';
import {landingPathFor, useAuth, type LoginPageState} from '../auth/useAuth';
import {Callout} from '../components/ui/Callout';
import {SoloPage} from '../components/ui/SoloPage';
import classes from './LoginPage.module.css';

const required = (label: string) => (value: string) =>
  value.trim() === '' ? `${label} is required` : null;

/** The login form. A blank field is marked and nothing is sent. */
export function LoginPage() {
  const {user, login, sessionExpired} = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState<string | null>(null);
  // Hidden once the user tries to log in, so it can't sit beside an error.
  const [expiredSeen, setExpiredSeen] = useState(false);
  const [busy, setBusy] = useState(false);
  const form = useForm({
    initialValues: {email: '', password: ''},
    validate: {email: required('Email'), password: required('Password')},
    // The last error no longer applies once the user edits a field.
    onValuesChange: () => setError(null),
  });

  if (user) return <Navigate to={landingPathFor(user.role)} replace />;

  async function handleSubmit({email, password}: typeof form.values) {
    setBusy(true);
    setError(null);
    setExpiredSeen(true);
    // After a timeout the next person on a shared tablet is likely someone
    // else, so they start at their landing page, not the last user's page.
    const from = sessionExpired
      ? undefined
      : (location.state as LoginPageState | null)?.from;
    try {
      await login(email, password);
      navigate(from ?? '/', {replace: true});
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not log in');
      setBusy(false);
    }
  }

  return (
    <SoloPage
      title="Log in"
      sub="Food and beverage inspection records"
      foot="For inspectors and store owners. Accounts are issued by your inspection agency."
    >
      <form
        className={classes.form}
        onSubmit={form.onSubmit(handleSubmit)}
        noValidate
      >
        {sessionExpired && !expiredSeen && (
          <Callout tone="wait" icon={<IconClockHour4 size={18} aria-hidden />}>
            {SESSION_EXPIRED_MESSAGE}
          </Callout>
        )}
        {error && <Callout tone="bad">{error}</Callout>}
        <TextInput
          label="Email"
          type="email"
          autoComplete="username"
          withAsterisk
          autoFocus
          {...form.getInputProps('email')}
        />
        <PasswordInput
          label="Password"
          autoComplete="current-password"
          withAsterisk
          {...form.getInputProps('password')}
        />
        <Button type="submit" loading={busy} fullWidth mt={6}>
          Log in
        </Button>
      </form>
    </SoloPage>
  );
}
