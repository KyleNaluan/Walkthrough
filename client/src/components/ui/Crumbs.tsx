import {Link} from 'react-router';
import classes from './Crumbs.module.css';

export interface Crumb {
  label: string;
  /** Leave out for the current page, which is the last crumb. */
  to?: string;
}

/** Where this page sits, such as "Stores / Main St Diner", above its title. */
export function Crumbs({items}: {items: Crumb[]}) {
  return (
    <nav aria-label="Breadcrumb" className={classes.crumbs}>
      <ol className={classes.list}>
        {items.map((item, i) => (
          <li key={i} className={classes.item}>
            {item.to ? (
              <Link to={item.to} className={classes.link}>
                {item.label}
              </Link>
            ) : (
              <span className={classes.current} aria-current="page">
                {item.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
