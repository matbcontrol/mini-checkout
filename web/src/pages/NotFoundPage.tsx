import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <>
      <title>Not found, Offcut</title>
      <h1>There is nothing here</h1>
      <p>
        Check the address or <Link to="/">go back to the prints</Link>.
      </p>
    </>
  );
}
