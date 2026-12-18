function initializeApp() {
  try {
    const appRoot = document.querySelector("[data-app-root]");

    if (!appRoot) {
      throw new Error("CampusFlow application root was not found.");
    }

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
