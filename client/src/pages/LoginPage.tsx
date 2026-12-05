import {
  Alert,
  Box,
  Button,
  Container,
  Group,
  Paper,
  PasswordInput,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import {useForm} from '@mantine/form';
import {
  IconAlertCircle,
  IconClockHour4,
  IconShieldLock,
} from '@tabler/icons-react';
import {useState} from 'react';
import {Navigate, useLocation, useNavigate} from 'react-router';
import {ApiError} from '../api';
import {SESSION_EXPIRED_MESSAGE} from '../auth/idleTimeout';
import {landingPathFor, useAuth, type LoginPageState} from '../auth/useAuth';
import {Emblem} from '../components/ui/Emblem';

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
    <Box component="main" mih="100vh">
      <Box bg="navy.9" pt={48} pb={96} px="md">
        <Stack gap="xs" align="center">
          <Emblem size="lg" />
          <Text c="navy.1" ta="center">
            Food and beverage inspection records
          </Text>
        </Stack>
      </Box>
      <Container size={420} px="md" mt={-64}>
        <Paper p={0} shadow="md">
          <Group
            gap={8}
            px="lg"
            py={10}
            bg="navy.0"
            style={{borderBottom: '1px solid var(--mantine-color-navy-1)'}}
          >
            <IconShieldLock size={16} color="var(--mantine-color-navy-8)" />
            <Text fz="xs" fw={700} tt="uppercase" lts={0.8} c="navy.9">
              Authorized access
            </Text>
          </Group>
          <Box p="lg">
            <Title order={1} size="h2" mb="md">
              Log in
            </Title>
            <form onSubmit={form.onSubmit(handleSubmit)} noValidate>
              <Stack>
                {sessionExpired && !expiredSeen && (
                  <Alert
                    color="yellow"
                    variant="light"
                    icon={<IconClockHour4 size={18} />}
                  >
                    {SESSION_EXPIRED_MESSAGE}
                  </Alert>
                )}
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
                {error && (
                  <Alert
                    color="red"
                    variant="light"
                    icon={<IconAlertCircle size={18} />}
                  >
                    {error}
                  </Alert>
                )}
                <Button type="submit" loading={busy} fullWidth>
                  Log in
                </Button>
              </Stack>
            </form>
          </Box>
        </Paper>
        <Text c="dimmed" fz="xs" ta="center" mt="md" mb="xl">
          For inspectors and store owners. Accounts are issued by your
          inspection agency.
        </Text>
      </Container>
    </Box>
  );
}
