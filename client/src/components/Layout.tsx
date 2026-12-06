import {AppShell, Button, UnstyledButton} from '@mantine/core';
import {useMediaQuery} from '@mantine/hooks';
import {
  IconBell,
  IconBuildingStore,
  IconLayoutDashboard,
  IconLogout,
  IconTicket,
  IconUserCircle,
  IconUserPlus,
  type Icon,
} from '@tabler/icons-react';
import {Link, Outlet, useLocation} from 'react-router';
import {useAuth} from '../auth/useAuth';
import {
  notificationsLabel,
  unreadBadge,
  useUnreadCount,
} from '../lib/useUnreadCount';
import {ROLE_LABEL} from '../status';
import type {User} from '../types';
import classes from './Layout.module.css';
import {NotificationBell} from './NotificationBell';
import {UserAvatar} from './UserAvatar';

/** The width where the sidebar replaces the top bar and tab bar. */
const DESKTOP = '(min-width: 62em)';

interface NavItem {
  to: string;
  label: string;
  icon: Icon;
  /** Other paths that belong to this item, such as an inspection to Stores. */
  also?: string[];
}

/** Whether the page at `pathname` is `path` or one of its sub-pages. */
function isUnder(pathname: string, path: string): boolean {
  return pathname === path || pathname.startsWith(`${path}/`);
}

function isActive(pathname: string, item: NavItem): boolean {
  return [item.to, ...(item.also ?? [])].some((path) =>
    isUnder(pathname, path),
  );
}

const DASHBOARD: NavItem = {
  to: '/dashboard',
  label: 'Dashboard',
  icon: IconLayoutDashboard,
};
const STORES: NavItem = {
  to: '/stores',
  label: 'Stores',
  icon: IconBuildingStore,
  also: ['/inspections'],
};
const TICKETS: NavItem = {to: '/tickets', label: 'Tickets', icon: IconTicket};

/** Dashboard comes first, for inspectors only (story 28). */
function mainItems(user: User | null): NavItem[] {
  return user?.role === 'inspector'
    ? [DASHBOARD, STORES, TICKETS]
    : [STORES, TICKETS];
}

function Wordmark() {
  return <span className={classes.wordmark}>Walkthrough</span>;
}

function LogOutButton({className}: {className: string}) {
  const {logout} = useAuth();
  return (
    <UnstyledButton className={className} onClick={logout}>
      <IconLogout size={18} stroke={1.75} />
      Log out
    </UnstyledButton>
  );
}

/** Desktop: the sidebar's nav, the user and Log out, inside its `<nav>`. */
function Sidebar() {
  const {user} = useAuth();
  const {pathname} = useLocation();
  const unread = useUnreadCount();
  const items: NavItem[] = [
    ...mainItems(user),
    {to: '/notifications', label: 'Notifications', icon: IconBell},
    ...(user?.role === 'inspector'
      ? [{to: '/owners/new', label: 'Add owner', icon: IconUserPlus}]
      : []),
  ];

  return (
    <>
      <Wordmark />
      <AppShell.Section grow>
        {items.map((item) => {
          const notifications = item.to === '/notifications';
          return (
            <Link
              key={item.to}
              to={item.to}
              className={classes.sideLink}
              aria-current={isActive(pathname, item) ? 'page' : undefined}
              aria-label={
                notifications ? notificationsLabel(unread) : undefined
              }
            >
              <item.icon size={18} stroke={1.75} />
              {item.label}
              {notifications && unread > 0 && (
                <span className={classes.count}>{unreadBadge(unread)}</span>
              )}
            </Link>
          );
        })}
      </AppShell.Section>
      {user && (
        <AppShell.Section className={classes.foot}>
          <Link
            to="/account"
            className={classes.user}
            aria-current={isUnder(pathname, '/account') ? 'page' : undefined}
          >
            <UserAvatar user={user} />
            <div>
              <div className={classes.userName}>
                {user.firstName} {user.lastName}
              </div>
              <div className={classes.userRole}>{ROLE_LABEL[user.role]}</div>
            </div>
          </Link>
          <LogOutButton className={classes.sideLink} />
        </AppShell.Section>
      )}
    </>
  );
}

/** Phones: the bottom tab bar. Add owner is on the Account page. */
function TabBar() {
  const {user} = useAuth();
  const {pathname} = useLocation();
  const items: NavItem[] = [
    ...mainItems(user),
    {
      to: '/account',
      label: 'Account',
      icon: IconUserCircle,
      also: ['/owners/new'],
    },
  ];
  return (
    <nav className={classes.tabBar} aria-label="Main">
      {items.map((item) => (
        <Link
          key={item.to}
          to={item.to}
          className={classes.tab}
          aria-current={isActive(pathname, item) ? 'page' : undefined}
        >
          <item.icon size={22} stroke={1.75} aria-hidden />
          {item.label}
        </Link>
      ))}
    </nav>
  );
}

/**
 * The shell around every logged-in page. On a desktop, a sidebar with the
 * nav, the user and Log out. On a phone, a navy top bar with the bell and
 * Log out, and a tab bar at the bottom, so Stores, Tickets and Log out are
 * on every page with no menu to open (AC 21.3).
 */
export function Layout() {
  const {logout} = useAuth();
  const desktop = useMediaQuery(DESKTOP, false, {
    getInitialValueInEffect: false,
  });

  return (
    <AppShell
      header={{height: 52, collapsed: desktop}}
      navbar={{width: 232, breakpoint: 'md', collapsed: {mobile: true}}}
      footer={{height: 60, collapsed: desktop}}
      padding="md"
    >
      {desktop ? (
        <AppShell.Navbar
          className={classes.sidebar}
          withBorder={false}
          aria-label="Main"
        >
          <Sidebar />
        </AppShell.Navbar>
      ) : (
        <>
          <AppShell.Header className={classes.topBar} withBorder={false}>
            <Wordmark />
            {/* Story 27: the unread count, on every page. */}
            <NotificationBell />
            <Button
              variant="subtle"
              className={classes.barButton}
              leftSection={<IconLogout size={18} />}
              onClick={logout}
            >
              Log out
            </Button>
          </AppShell.Header>
          <AppShell.Footer withBorder={false}>
            <TabBar />
          </AppShell.Footer>
        </>
      )}
      <AppShell.Main>
        <div className={classes.page}>
          <Outlet />
        </div>
      </AppShell.Main>
    </AppShell>
  );
}
