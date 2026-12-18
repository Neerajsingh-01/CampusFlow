import { getPage, getRoute, routeNames } from "./views.js";
import { fetchHealthStatus } from "./services/api.js";

function initializeApp() {
  try {
    const appRoot = document.querySelector("[data-app-root]");
    const main = document.querySelector("#main-content");
    const pageTitle = document.querySelector("[data-page-title]");
    const sidebar = document.querySelector("#primary-navigation");
    const menuToggle = document.querySelector("[data-nav-toggle]");
    const navBackdrop = document.querySelector("[data-nav-backdrop]");
    let healthCheckStarted = false;
    let backendStatus = { state: "checking", label: "Checking…" };

    if (!appRoot || !main || !pageTitle || !sidebar || !menuToggle || !navBackdrop) {
      throw new Error("CampusFlow application shell is incomplete.");
    }

    function closeMobileNavigation({ returnFocus = false } = {}) {
      sidebar.classList.remove("is-open");
      navBackdrop.hidden = true;
      menuToggle.setAttribute("aria-expanded", "false");
      menuToggle.setAttribute("aria-label", "Open navigation");
      document.body.classList.remove("mobile-nav-open");

      if (returnFocus) {
        menuToggle.focus();
      }
    }

    function renderCurrentRoute({ focusMain = false } = {}) {
      const route = getRoute(window.location.hash);
      const page = getPage(route);

      if (!window.location.hash || !routeNames.has(route)) {
        window.history.replaceState({ route: "dashboard" }, "", "#/dashboard");
      }

      pageTitle.textContent = page.title;
      main.innerHTML = page.content;
      document.title = `CampusFlow — ${page.title}`;
      updateBackendStatus();

      document.querySelectorAll("[data-route]").forEach((link) => {
        if (link.dataset.route === route) {
          link.setAttribute("aria-current", "page");
        } else {
          link.removeAttribute("aria-current");
        }
      });

      closeMobileNavigation();

      if (route === "dashboard") {
        startHealthCheck();
      }

      if (focusMain) {
        main.focus({ preventScroll: true });
      }
    }

    function updateBackendStatus() {
      const statusElement = document.querySelector("[data-api-status]");

      if (!statusElement) {
        return;
      }

      statusElement.dataset.state = backendStatus.state;
      statusElement.textContent = backendStatus.label;
    }

    function startHealthCheck() {
      if (healthCheckStarted) {
        return;
      }

      healthCheckStarted = true;
      fetchHealthStatus()
        .then(() => {
          backendStatus = { state: "connected", label: "Connected" };
        })
        .catch(() => {
          backendStatus = { state: "unavailable", label: "Unavailable" };
        })
        .finally(updateBackendStatus);
    }

    document.addEventListener("click", (event) => {
      const link = event.target.closest("a[data-route]");

      if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }

      const route = link.dataset.route;

      if (!routeNames.has(route)) {
        return;
      }

      event.preventDefault();

      if (getRoute(window.location.hash) !== route) {
        window.history.pushState({ route }, "", `#/${route}`);
      }

      renderCurrentRoute({ focusMain: true });
    });

    menuToggle.addEventListener("click", () => {
      const isOpen = sidebar.classList.toggle("is-open");
      navBackdrop.hidden = !isOpen;
      menuToggle.setAttribute("aria-expanded", String(isOpen));
      menuToggle.setAttribute("aria-label", isOpen ? "Close navigation" : "Open navigation");
      document.body.classList.toggle("mobile-nav-open", isOpen);
    });

    navBackdrop.addEventListener("click", () => closeMobileNavigation({ returnFocus: true }));

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && sidebar.classList.contains("is-open")) {
        closeMobileNavigation({ returnFocus: true });
      }
    });

    window.addEventListener("popstate", () => renderCurrentRoute());
    window.addEventListener("hashchange", () => renderCurrentRoute());

    renderCurrentRoute();
    appRoot.dataset.initialized = "true";
  } catch (error) {
    console.error("CampusFlow could not initialize.", error);
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initializeApp, { once: true });
} else {
  initializeApp();
}
