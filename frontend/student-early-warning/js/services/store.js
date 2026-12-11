/* localStorage persistence. Only api.js should use this file. */
window.SEWS = window.SEWS || {};

SEWS.store = (() => {
  const DATA_KEY = 'sews.data.v1';
  const SESSION_KEY = 'sews.session';
  let memory = null;

  function load() {
    if (memory) return memory;
    try {
      const saved = JSON.parse(localStorage.getItem(DATA_KEY));
      if (saved && Array.isArray(saved.students) && Array.isArray(saved.alerts)) memory = saved;
    } catch (error) { /* unreadable or blocked storage: fall back to sample data */ }
    if (!memory) { memory = SEWS.createSampleData(); save(); }
    return memory;
  }

  function save() {
    try { localStorage.setItem(DATA_KEY, JSON.stringify(memory)); }
    catch (error) { /* storage blocked: changes last until the page closes */ }
  }

  function reset() { memory = SEWS.createSampleData(); save(); }

  // sessionStorage keeps one sign-in per tab, so each role can be open side by side.
  const session = {
    get() { try { const value = JSON.parse(sessionStorage.getItem(SESSION_KEY)); if (value && value.token) return value; sessionStorage.removeItem(SESSION_KEY); return null; } catch (error) { return null; } },
    set(value) { sessionStorage.setItem(SESSION_KEY, JSON.stringify(value)); },
    clear() { sessionStorage.removeItem(SESSION_KEY); },
  };

  function onExternalChange(callback) {
    window.addEventListener('storage', (event) => {
      if (event.key === DATA_KEY) { memory = null; callback(); }
    });
  }

  return { load, save, reset, session, onExternalChange };
})();
