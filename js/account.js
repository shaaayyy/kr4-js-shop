(() => {
  const dialog = document.querySelector('#account-dialog');
  const trigger = document.querySelector('[data-account]');
  const form = dialog.querySelector('form');
  const status = form.querySelector('[role="status"]');
  const dashboardStatus = dialog.querySelector('[data-dashboard-status]');
  const submit = form.querySelector('[type="submit"]');
  const modeToggle = form.querySelector('[data-account-mode]');
  const login = form.elements.namedItem('login');
  const email = form.elements.namedItem('email');
  const password = form.elements.namedItem('password');
  const emailField = form.querySelector('[data-registration-email]');
  const dashboard = dialog.querySelector('.account-profile');
  const description = dialog.querySelector('#account-description');
  const close = dialog.querySelector('[data-account-close]');
  const logout = dialog.querySelector('[data-account-logout]');
  const tabs = [...dialog.querySelectorAll('[role="tab"]')];
  const preference = dialog.querySelector('[data-offer-preference]');
  const readAll = dialog.querySelector('[data-read-all]');
  const dateFormatter = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium' });
  let registering = true;
  let busy = false;
  let dashboardBusy = false;
  let revision = 0;
  let current;

  const element = (tag, text = '', className = '') => {
    const node = document.createElement(tag);
    node.textContent = text;
    node.className = className;
    return node;
  };

  function showTab(tab, focus = false) {
    for (const candidate of tabs) {
      const active = candidate === tab;
      candidate.tabIndex = active ? 0 : -1;
      candidate.setAttribute('aria-selected', String(active));
      document.getElementById(candidate.getAttribute('aria-controls')).hidden = !active;
    }
    if (focus) tab.focus();
  }

  for (const [index, tab] of tabs.entries()) {
    tab.addEventListener('click', () => showTab(tab));
    tab.addEventListener('keydown', (event) => {
      let next;
      switch (event.key) {
        case 'ArrowRight':
          next = (index + 1) % tabs.length;
          break;
        case 'ArrowLeft':
          next = (index + tabs.length - 1) % tabs.length;
          break;
        case 'Home':
          next = 0;
          break;
        case 'End':
          next = tabs.length - 1;
          break;
        default:
          return;
      }
      event.preventDefault();
      showTab(tabs[next], true);
    });
  }
  dialog.querySelectorAll('[data-account-jump]').forEach((button) => {
    button.addEventListener('click', () => {
      showTab(document.getElementById('account-tab-' + button.dataset.accountJump), true);
    });
  });

  function setMode(registration) {
    registering = registration;
    emailField.hidden = email.disabled = !registration;
    password.autocomplete = registration ? 'new-password' : 'current-password';
    submit.textContent = registration ? 'Зарегистрироваться' : 'Войти';
    modeToggle.textContent = registration ? 'Уже есть аккаунт? Войти' : 'Создать аккаунт';
    status.textContent = '';
    password.value = '';
  }

  function showProfile(profile) {
    form.hidden = description.hidden = Boolean(profile);
    dashboard.hidden = !profile;
    form.reset();
    status.textContent = '';
    dashboardStatus.textContent = '';
    if (profile) {
      dialog.querySelector('[data-profile-login]').textContent = profile.login;
      dialog.querySelector('[data-profile-email]').textContent = profile.email;
      dialog.querySelector('[data-profile-avatar]').textContent = [
        ...profile.login,
      ][0].toUpperCase();
      showTab(tabs[0]);
    }
  }

  function renderFavorites() {
    const items = [...favorites].map((id) => {
      const product = find(id);
      const entry = element('li');
      const link = element('a', product[0]);
      link.href = 'product.html?id=' + encodeURIComponent(id);
      entry.append(link, element('span', itemPrice(product)));
      return entry;
    });
    dialog.querySelector('[data-account-favorites]').replaceChildren(...items);
    dialog.querySelector('[data-account-empty]').hidden = items.length > 0;
    dialog.querySelector('[data-favorite-count]').textContent = String(items.length);
  }

  function renderOrders(orders) {
    const items = orders.map((order) => {
      const row = element('li');
      const heading = element('div', '', 'account-record__heading');
      heading.append(
        element('strong', 'Заказ № ' + order.id),
        element('span', 'Оформлен', 'account-record__tag'),
      );
      row.append(heading);
      const details = element(
        'p',
        dateFormatter.format(new Date(order.date)) + ' · ' + formatPrice(order.total),
        'muted',
      );
      const names = order.items.map((line) => line.title + ' × ' + line.quantity).join(', ');
      row.append(details, element('p', names || 'Состав заказа не указан'));
      if (order.promoCode) {
        row.append(element('p', order.promoCode + ' · скидка ' + formatPrice(order.discount || 0), 'muted'));
      }
      return row;
    });
    dialog.querySelector('[data-account-orders]').replaceChildren(...items);
    dialog.querySelector('[data-account-orders-empty]').hidden = orders.length > 0;
    dialog.querySelector('[data-order-count]').textContent = String(orders.length);
    dialog.querySelector('[data-account-recent]').textContent = orders.length
      ? 'Последний заказ: № ' +
        orders[0].id +
        ' · ' +
        dateFormatter.format(new Date(orders[0].date))
      : 'Здесь появятся заказы, оформленные после входа.';
  }

  function renderBadge(notifications) {
    const unread = notifications.filter((item) => !item.read).length;
    for (const badge of [
      trigger.querySelector('[data-header-unread]'),
      dialog.querySelector('[data-tab-unread]'),
    ]) {
      badge.hidden = unread === 0;
      badge.textContent = unread > 99 ? '99+' : String(unread);
    }
    trigger.querySelector('[data-header-announcement]').textContent = unread
      ? ' · Непрочитанных уведомлений: ' + unread
      : '';
    dialog.querySelector('[data-unread-count]').textContent = String(unread);
    return unread;
  }

  function renderNotifications(notifications) {
    const list = dialog.querySelector('[data-account-notifications]');
    const rows = notifications.map((notice) => {
      const row = element('li');
      row.classList.toggle('account-record--unread', !notice.read);
      const heading = element('div', '', 'account-record__heading');
      heading.append(element('strong', notice.title));
      if (!notice.read) heading.append(element('span', 'Новое', 'account-record__tag'));
      row.append(heading);
      if (notice.kind !== 'order') {
        const prices = element('p', '', 'account-notice__prices');
        const bundle = notice.kind === 'bundle';
        prices.append(
          element(
            bundle ? 'span' : 's',
            (bundle ? 'По отдельности: ' : '') + formatPrice(notice.oldPrice),
          ),
          element('strong', (bundle ? 'В комплекте: ' : '') + formatPrice(notice.price)),
        );
        const link = element('a', 'Открыть товар', 'text-link');
        link.href = 'product.html?id=' + encodeURIComponent(notice.productId);
        row.append(prices, link);
      } else {
        row.append(element('p', dateFormatter.format(new Date(notice.date)), 'muted'));
      }
      if (!notice.read) {
        const button = element('button', 'Отметить прочитанным', 'text-link');
        button.type = 'button';
        button.dataset.readNotice = notice.id;
        button.setAttribute('aria-label', 'Отметить прочитанным: ' + notice.title);
        row.append(button);
      }
      return row;
    });
    list.replaceChildren(...rows);
    dialog.querySelector('[data-notifications-empty]').hidden = notifications.length > 0;
    const unread = renderBadge(notifications);
    readAll.disabled = dashboardBusy || unread === 0;
  }

  function renderDashboard(view) {
    current = view;
    if (!view.profile) {
      renderBadge([]);
      return;
    }
    preference.checked = view.offersEnabled;
    renderFavorites();
    renderOrders(view.orders);
    renderNotifications(view.notifications);
  }

  function setBusy(value) {
    busy = value;
    submit.disabled = modeToggle.disabled = logout.disabled = value;
  }

  async function refreshProfile(show = false) {
    const stamp = revision;
    const view = await apiRequest('account');
    if (stamp !== revision) return;
    if (show) showProfile(view.profile);
    renderDashboard(view);
  }

  trigger.addEventListener('click', async () => {
    dialog.showModal();
    if (busy || dashboardBusy) return;
    setBusy(true);
    try {
      await refreshProfile(true);
    } catch (error) {
      toast(error.message, 'error');
      showProfile(null);
      status.textContent = error.message;
    } finally {
      setBusy(false);
    }
  });
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    password.value = '';
  });
  modeToggle.addEventListener('click', () => {
    setMode(!registering);
    login.focus();
  });
  logout.addEventListener('click', async () => {
    revision++;
    setBusy(true);
    try {
      await apiRequest('logout', {});
      document.dispatchEvent(new Event('freq:session-change'));
      showProfile(null);
      renderDashboard({ profile: null });
      setMode(false);
      login.focus();
    } catch (error) {
      toast(error.message, 'error');
      dashboardStatus.textContent = error.message;
    } finally {
      setBusy(false);
    }
  });
  document.addEventListener('freq:collections-change', () => {
    if (!dashboard.hidden) renderFavorites();
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy) return;
    revision++;
    setBusy(true);
    status.textContent = '';
    const inputs = { login: login.value.trim(), password: password.value };
    if (registering) inputs.email = email.value.trim();
    try {
      await apiRequest(registering ? 'register' : 'login', inputs);
      document.dispatchEvent(new Event('freq:session-change'));
      await refreshProfile(true);
      if (dialog.open) close.focus();
    } catch (error) {
      toast(error.message, 'error');
      status.textContent = error.message;
    } finally {
      password.value = '';
      setBusy(false);
    }
  });

  async function changeNotifications(endpoint, payload, restoreFocus = false) {
    if (dashboardBusy || !current?.profile) return;
    dashboardBusy = preference.disabled = logout.disabled = true;
    readAll.disabled = true;
    const stamp = ++revision;
    dashboardStatus.textContent = '';
    try {
      const data = await apiRequest(endpoint, payload);
      if (stamp !== revision) return;
      renderDashboard(data);
      dashboardStatus.textContent = endpoint.endsWith('read')
        ? 'Уведомления обновлены.'
        : 'Настройки сохранены.';
      if (restoreFocus && dialog.open) document.getElementById('account-tab-notifications').focus();
    } catch (error) {
      toast(error.message, 'error');
      dashboardStatus.textContent = error.message;
      preference.checked = current.offersEnabled;
    } finally {
      dashboardBusy = preference.disabled = logout.disabled = false;
      readAll.disabled = !current?.notifications?.some((notice) => !notice.read);
    }
  }

  readAll.addEventListener('click', () =>
    changeNotifications('account/notifications/read', { id: 'all' }, true),
  );
  dialog.querySelector('[data-account-notifications]').addEventListener('click', (event) => {
    const button = event.target.closest('[data-read-notice]');
    if (button)
      changeNotifications('account/notifications/read', { id: button.dataset.readNotice }, true);
  });
  preference.addEventListener('change', () => {
    changeNotifications('account/preferences', { offersEnabled: preference.checked });
  });
  document.addEventListener('freq:order-saved', () => refreshProfile().catch(() => {}));
  refreshProfile().catch(() => {});
})();
