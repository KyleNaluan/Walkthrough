import {Button} from '@mantine/core';
import {Link} from 'react-router';
import {SoloPage} from '../components/ui/SoloPage';

export function NotFoundPage() {
  return (
    <SoloPage
      record="Error 404"
      title="Page not found"
      sub="The link may be old or mistyped."
    >
      <Button component={Link} to="/" fullWidth>
        Go to the start page
      </Button>
    </SoloPage>
  );
}
