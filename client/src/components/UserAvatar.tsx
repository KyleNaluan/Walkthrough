import {Avatar} from '@mantine/core';
import type {User} from '../types';

/** The user's initials in a navy square, such as "JR". */
export function UserAvatar({user, size = 28}: {user: User; size?: number}) {
  return (
    <Avatar
      size={size}
      radius="sm"
      color="navy"
      variant="light"
      aria-hidden
      fz={size >= 40 ? 'lg' : 'xs'}
      fw={700}
    >
      {user.firstName.charAt(0)}
      {user.lastName.charAt(0)}
    </Avatar>
  );
}
