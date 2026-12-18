const dashboardContent = `
  <section class="dashboard-intro" aria-labelledby="dashboard-heading">
    <div class="dashboard-intro__copy">
      <p class="eyebrow">Campus overview</p>
      <h2 id="dashboard-heading" tabindex="-1">Welcome to CampusFlow</h2>
      <p class="dashboard-intro__description">Your campus scheduling workspace is ready for setup. Current status: system setup in progress.</p>
    </div>
    <p class="system-status"><span class="system-status__dot" aria-hidden="true"></span>System setup in progress</p>
  </section>

  <div class="dashboard-grid">
    <section class="panel" aria-labelledby="workspace-status-heading">
      <header class="panel__header">
        <h3 class="panel__title" id="workspace-status-heading">Workspace status</h3>
        <p class="panel__description">A clear view of what is configured so far.</p>
      </header>
      <ul class="status-list">
        <li class="status-row"><span class="status-row__label">Backend API</span><span class="backend-status" data-api-status data-state="checking" role="status" aria-live="polite">Checking…</span></li>
        <li class="status-row"><span class="status-row__label">Academic setup</span><span class="status-value"><span class="status-value__mark" aria-hidden="true">—</span>Not configured</span></li>
        <li class="status-row"><span class="status-row__label">Timetable generation</span><span class="status-value"><span class="status-value__mark" aria-hidden="true">—</span>No timetable generated</span></li>
        <li class="status-row"><span class="status-row__label">Disruption management</span><span class="status-value"><span class="status-value__mark" aria-hidden="true">—</span>Not configured</span></li>
      </ul>
    </section>

    <section class="panel" aria-labelledby="activity-heading">
      <header class="panel__header">
        <h3 class="panel__title" id="activity-heading">Recent activity</h3>
        <p class="panel__description">Updates from your scheduling workspace.</p>
      </header>
      <div class="activity-empty">
        <span class="activity-empty__icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 5.5h16v14H4zM8 3.5v4M16 3.5v4M4 9h16M8 13h3m-3 3h6"/></svg></span>
        <h3>No recent activity</h3>
        <p>Activity will appear here when scheduling work begins.</p>
      </div>
    </section>
  </div>
`;

const modules = {
  timetables: { title: "Timetables", description: "Timetable generation and management are under development. No timetables are available yet." },
  "academic-setup": { title: "Academic Setup", description: "Academic structure setup is under development. This module is not available yet." },
  disruptions: { title: "Disruptions", description: "Disruption management is under development. No disruption workflows are available yet." },
  analytics: { title: "Analytics", description: "Analytics is under development. No reporting or calculations are available yet." },
  settings: { title: "Settings", description: "Workspace settings are under development. This module is not available yet." },
};

export const routeNames = new Set(["dashboard", ...Object.keys(modules)]);

export function getRoute(hash) {
  const route = hash.replace(/^#\/?/, "").split(/[/?]/, 1)[0];
  return routeNames.has(route) ? route : "dashboard";
}

export function getPage(route) {
  if (route === "dashboard") {
    return { title: "Dashboard", content: dashboardContent };
  }

  const module = modules[route] ?? modules.timetables;

  return {
    title: module.title,
    content: `<section class="placeholder-page" aria-labelledby="module-heading"><span class="placeholder-page__label">Under development</span><h2 id="module-heading" tabindex="-1">${module.title}</h2><p>${module.description}</p></section>`,
  };
}
