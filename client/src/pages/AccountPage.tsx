import {Button, Text} from '@mantine/core';
import {IconUserPlus} from '@tabler/icons-react';
import {Link} from 'react-router';
import {useAuth} from '../auth/useAuth';
import {UserAvatar} from '../components/UserAvatar';
import {Dl} from '../components/ui/Dl';
import {PageTitle} from '../components/ui/PageTitle';
import {Panel} from '../components/ui/Panel';
import {ROLE_LABEL} from '../status';
import classes from './AccountPage.module.css';

/**
 * The logged-in user's name, role and email. On a phone this is also where
 * an inspector finds Add owner, which the sidebar shows on a desktop.
 */
export function AccountPage() {
  const {user} = useAuth();
  if (!user) return null;
  return (
    <div className={classes.page}>
      <PageTitle title="Account" />
      <Panel>
        <div className={classes.who}>
          <UserAvatar user={user} size={52} />
          <div>
            <h2 className={classes.name}>
              {user.firstName} {user.lastName}
            </h2>
            <Text fz="sm" c="dimmed">
              {ROLE_LABEL[user.role]}
            </Text>
          </div>
        </div>
        <div className={classes.details}>
          <Dl stack rows={[['Email', user.email]]} />
        </div>
      </Panel>
      {user.role === 'inspector' && (
        <Panel
          title="Store owners"
          sub="Add an owner's account before you add their store."
        >
          <div className={classes.action}>
            <Button
              component={Link}
              to="/owners/new"
              variant="default"
              leftSection={<IconUserPlus size={18} />}
            >
              Add owner
            </Button>
          </div>
        </Panel>
      )}
    </div>
  );
}
