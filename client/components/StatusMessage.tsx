import type {ReactNode} from 'react';
export function StatusMessage({children, error = false}: {children: ReactNode; error?: boolean}) {
  return <p className={error ? 'status error' : 'status'} role={error ? 'alert' : 'status'}>{children}</p>;
}
