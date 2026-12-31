export function HomeSkeleton(){
  return <div className="sq-home" role="status" aria-live="polite" aria-label="Opening workspace">
    <p className="sq-kicker">ShopIQ</p><h1>Opening your workspace…</h1>
    <div aria-hidden="true" className="sq-action-grid"><div className="sq-primary tone-leaf"/><div className="sq-secondary"/><div className="sq-secondary"/></div>
  </div>;
}

