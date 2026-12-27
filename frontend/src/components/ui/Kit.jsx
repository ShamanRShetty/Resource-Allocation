import { createElement } from 'react';
import { useState } from 'react';
import { ChevronLeft, ChevronRight, Search, Moon, Sun, X } from 'lucide-react';
import * as Dialog from '@radix-ui/react-dialog';

export function Button({ variant = 'primary', className = '', ...props }) {
  return <button type="button" className={'action ' + variant + ' ' + className} {...props} />;
}
export function Input({ className = '', ...props }) {
  return <input className={'input ' + className} {...props} />;
}
export function Select({ label, children, ...props }) {
  return (
    <select className="input" aria-label={label} {...props}>
      {children}
    </select>
  );
}
export function Badge({ tone = 'teal', children }) {
  return <span className={'status-chip ' + tone}>{children}</span>;
}
export function Metric({ icon: Icon, title, value, tone, loading }) {
  return (
    <div className="metric">
      <span className={'symbol ' + tone}>{createElement(Icon, { size: 24, 'aria-hidden': true })}</span>
      <div>
        {loading ? <div aria-label="Loading" className="skeleton" /> : <strong>{value}</strong>}
        <span>{title}</span>
      </div>
    </div>
  );
}
export function Theme() {
  const [dark, toggle] = useState(() => document.documentElement.dataset.theme === 'dark');
  return (
    <Button
      variant="icon"
      aria-label="Dark mode"
      title="Dark mode"
      aria-pressed={dark}
      onClick={() => {
        const mode = dark ? 'light' : 'dark';
        document.documentElement.dataset.theme = mode;
        localStorage.setItem('theme', mode);
        toggle(!dark);
      }}
    >
      {dark ? <Sun size={19} /> : <Moon size={19} />}
    </Button>
  );
}
export function Modal({ title, close, children, drawer = false }) {
  const [trigger] = useState(() => document.activeElement);
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="veil" />
        <Dialog.Content
          aria-describedby={undefined}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            trigger?.focus();
          }}
          className={drawer ? 'popup drawer' : 'popup'}
        >
          <div className="flex items-center justify-between mb-4">
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close asChild>
              <Button variant="icon" aria-label="Close">
                <X size={20} />
              </Button>
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function Pagination({ page, total, change }) {
  return (
    <div className="pager">
      <Button
        variant="icon"
        aria-label="Previous page"
        disabled={page === 1}
        onClick={() => change(page - 1)}
      >
        <ChevronLeft />
      </Button>
      Page {page} of {total}
      <Button
        variant="icon"
        aria-label="Next page"
        disabled={page === total}
        onClick={() => change(page + 1)}
      >
        <ChevronRight />
      </Button>
    </div>
  );
}
export function Filter({ label, value, change }) {
  return (
    <label className="filter">
      <Search size={18} />
      <Input
        type="search"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(e) => change(e.target.value)}
      />
    </label>
  );
}
export function DataTable({ rows, columns, caption }) {
  const [page, setPage] = useState(1);
  const count = Math.max(1, Math.ceil(rows.length / 8)),
    current = Math.min(page, count);
  return (
    <>
      <div className="overflow-x-auto" role="region" tabIndex={0} aria-label={caption}>
        <table className="w-full">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              {Object.keys(columns).map((label) => (
                <th scope="col" key={label}>
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice((current - 1) * 8, current * 8).map((row) => (
              <tr key={row.id}>
                {Object.entries(columns).map(([name, render]) => (
                  <td key={name}>{render(row)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && <p role="status">No matching records.</p>}
      {count > 1 && <Pagination page={current} total={count} change={setPage} />}
    </>
  );
}
