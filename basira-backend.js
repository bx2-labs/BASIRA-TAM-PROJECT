(function () {
  'use strict';

  const SUPABASE_URL = 'https://pefsvrkgnlvcvqpumzls.supabase.co';
  const SUPABASE_ANON_KEY = 'sb_publishable_qnFHnIpK6jL8SiAdmkW5Kw_1u4NXO9y';

  const STATUS_LABELS = {
    pending: 'قيد المراجعة',
    confirmed: 'مقبول',
    rescheduled: 'مؤجّل',
    cancelled: 'ملغى / مرفوض',
    rejected: 'مرفوض'
  };

  let supabaseClient = null;
  let currentSession = null;
  let currentProfile = null;
  let bookingsRealtimeChannel = null;
  let postsRealtimeChannel = null;
  let deferredInstallPrompt = null;

  function isRunningStandalone() {
    return (
      (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
      window.navigator.standalone === true
    );
  }

  function isIOSBrowser() {
    return /iphone|ipad|ipod/i.test(window.navigator.userAgent || '');
  }

  function isInstallDismissedRecently() {
    try {
      if (localStorage.getItem('basira_pwa_installed') === '1') return true;
      const until = Number(localStorage.getItem('basira_pwa_dismiss_until') || '0');
      return until > Date.now();
    } catch (_) {
      return false;
    }
  }

  function dismissInstallForNow(days) {
    try {
      const ms = (days || 3) * 24 * 60 * 60 * 1000;
      localStorage.setItem('basira_pwa_dismiss_until', String(Date.now() + ms));
    } catch (_) {
      // ignore
    }
    const box = document.getElementById('basiraInstallPrompt');
    if (box) box.remove();
  }

  function renderInstallPromptCard() {
    if (isRunningStandalone() || isInstallDismissedRecently()) return;
    if (!deferredInstallPrompt && !isIOSBrowser()) return;
    if (!document.body) return;

    let box = document.getElementById('basiraInstallPrompt');
    if (box) return;

    box = document.createElement('aside');
    box.id = 'basiraInstallPrompt';
    box.setAttribute('aria-label', 'تثبيت تطبيق بصيرة');
    box.style.cssText = [
      'position:fixed',
      'bottom:86px',
      'left:50%',
      'transform:translateX(-50%)',
      'width:calc(100% - 24px)',
      'max-width:420px',
      'z-index:9998',
      'background:#ffffff',
      'border:1.5px solid rgba(155,28,99,0.28)',
      'border-radius:18px',
      'box-shadow:0 14px 32px rgba(155,28,99,0.2)',
      'padding:13px 14px',
      'direction:rtl',
      'font-family:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif',
      'color:#2d1b24'
    ].join(';');

    box.innerHTML =
      '<div style="display:flex;align-items:center;gap:11px;">' +
        '<img src="images/icon-192.png" alt="بصيرة" style="width:44px;height:44px;border-radius:12px;border:1px solid #f1cadc;object-fit:contain;flex-shrink:0;background:#fff8fb;" />' +
        '<div style="flex:1;min-width:0;">' +
          '<div style="font-size:0.92rem;font-weight:800;color:#9b1c63;line-height:1.3;">تثبيت تطبيق بصيرة</div>' +
          '<div id="basiraInstallDesc" style="font-size:0.79rem;color:#6e5260;line-height:1.45;margin-top:2px;">ثبّتي نسخة مستقلة على هاتفك للوصول السريع بدون شريط المتصفح.</div>' +
        '</div>' +
      '</div>' +
      '<div id="basiraIosHint" style="display:none;margin-top:9px;padding:8px 10px;border-radius:10px;background:#fff6fa;border:1px solid #f1cadc;font-size:0.78rem;color:#7d144e;line-height:1.55;">' +
        'على iPhone/iPad: اضغطي على زر <strong>المشاركة (Share)</strong> ثم اختاري <strong>إضافة إلى الشاشة الرئيسية</strong>.' +
      '</div>' +
      '<div style="display:flex;align-items:center;gap:8px;margin-top:11px;">' +
        '<button type="button" id="basiraInstallAcceptBtn" style="flex:1;border:none;border-radius:12px;padding:9px 12px;background:linear-gradient(135deg,#9b1c63 0%,#b52474 100%);color:#ffffff;font-family:inherit;font-size:0.84rem;font-weight:800;cursor:pointer;">تثبيت التطبيق</button>' +
        '<button type="button" id="basiraInstallDismissBtn" style="border:1px solid rgba(155,28,99,0.22);border-radius:12px;padding:9px 14px;background:#fde7f1;color:#7d144e;font-family:inherit;font-size:0.82rem;font-weight:800;cursor:pointer;">لاحقاً</button>' +
      '</div>';

    document.body.appendChild(box);

    const acceptBtn = document.getElementById('basiraInstallAcceptBtn');
    const dismissBtn = document.getElementById('basiraInstallDismissBtn');
    const iosHint = document.getElementById('basiraIosHint');

    if (dismissBtn) {
      dismissBtn.addEventListener('click', function () {
        dismissInstallForNow(3);
      });
    }

    if (acceptBtn) {
      acceptBtn.addEventListener('click', async function () {
        if (deferredInstallPrompt) {
          acceptBtn.disabled = true;
          try {
            deferredInstallPrompt.prompt();
            const choice = await deferredInstallPrompt.userChoice;
            if (choice && choice.outcome === 'accepted') {
              try { localStorage.setItem('basira_pwa_installed', '1'); } catch (_) {}
              box.remove();
            } else {
              acceptBtn.disabled = false;
            }
            deferredInstallPrompt = null;
          } catch (_) {
            acceptBtn.disabled = false;
          }
        } else if (isIOSBrowser() && iosHint) {
          iosHint.style.display = 'block';
          acceptBtn.textContent = 'حسناً، فهمت';
          acceptBtn.onclick = function () {
            dismissInstallForNow(7);
          };
        }
      });
    }
  }

  // التقاط حدث التثبيت باكراً قبل DOMContentLoaded حتى لا يضيع
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredInstallPrompt = e;
    renderInstallPromptCard();
  });

  window.addEventListener('appinstalled', function () {
    deferredInstallPrompt = null;
    try { localStorage.setItem('basira_pwa_installed', '1'); } catch (_) {}
    const box = document.getElementById('basiraInstallPrompt');
    if (box) box.remove();
  });

  function getClient() {
    if (supabaseClient) return supabaseClient;
    if (!window.supabase || typeof window.supabase.createClient !== 'function') {
      console.error('Supabase JS SDK is not loaded.');
      return null;
    }
    supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    });
    return supabaseClient;
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('./sw.js').catch(function (err) {
          console.warn('Service worker registration skipped:', err);
        });
      });
    }
  }

  function escapeHTML(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function translateAuthError(error) {
    const msg = (error && error.message ? error.message : String(error || '')).toLowerCase();
    if (msg.includes('invalid login credentials')) return 'البريد الإلكتروني أو كلمة المرور غير صحيحة.';
    if (msg.includes('email not confirmed')) return 'يرجى تأكيد بريدك الإلكتروني أولاً من رسالة التفعيل.';
    if (msg.includes('user already registered')) return 'هذا البريد الإلكتروني مسجل مسبقاً. يمكنك تسجيل الدخول.';
    if (msg.includes('password should be at least')) return 'كلمة المرور يجب أن تتكون من 6 أحرف على الأقل.';
    if (msg.includes('rate limit')) return 'تم إرسال عدة محاولات متتالية، يرجى الانتظار قليلاً ثم المحاولة.';
    if (msg.includes('provider is not enabled')) return 'مزود تسجيل الدخول هذا غير مفعّل حالياً في إعدادات Supabase.';
    return error && error.message ? error.message : 'حدث خطأ غير متوقع، يرجى المحاولة مجدداً.';
  }

  function formatArabicDate(isoStr) {
    if (!isoStr) return '';
    const dt = new Date(isoStr);
    if (Number.isNaN(dt.getTime())) return String(isoStr).slice(0, 10);
    return dt.toLocaleDateString('ar-DZ', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  }

  function formatArabicDateTime(isoStr) {
    if (!isoStr) return '';
    const dt = new Date(isoStr);
    if (Number.isNaN(dt.getTime())) return String(isoStr);
    return dt.toLocaleString('ar-DZ', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function getStatusLabel(status) {
    const key = String(status || 'pending').toLowerCase().trim();
    return STATUS_LABELS[key] || status || 'قيد المراجعة';
  }

  async function ensureProfile(user) {
    const client = getClient();
    if (!client || !user) return null;

    const meta = user.user_metadata || {};
    const metaName = (meta.full_name || meta.name || '').trim();

    const { data: existing, error: selectErr } = await client
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    if (selectErr) {
      console.warn('Profile select error:', selectErr.message);
      return null;
    }

    if (!existing) {
      const insertPayload = {
        id: user.id,
        email: user.email || '',
        full_name: metaName,
        role: 'parent'
      };
      const { data: created, error: insertErr } = await client
        .from('profiles')
        .upsert(insertPayload, { onConflict: 'id' })
        .select('*')
        .single();

      if (insertErr) {
        console.warn('Profile creation error:', insertErr.message);
        return null;
      }
      currentProfile = created;
      await logActivity('إنشاء الحساب والملف الشخصي', 'الحساب', { source: 'auto_profile' });
      return created;
    }

    // تعبئة الاسم أو البريد فقط إذا كانا فارغين دون المساس ببيانات المستخدم المحفوظة
    const patch = {};
    if (!existing.email && user.email) patch.email = user.email;
    if (!existing.full_name && metaName) patch.full_name = metaName;

    if (Object.keys(patch).length > 0) {
      const { data: updated } = await client
        .from('profiles')
        .update(patch)
        .eq('id', user.id)
        .select('*')
        .single();
      currentProfile = updated || existing;
      return currentProfile;
    }

    currentProfile = existing;
    return existing;
  }

  async function getSessionAndProfile() {
    const client = getClient();
    if (!client) return { session: null, user: null, profile: null };

    const { data, error } = await client.auth.getSession();
    if (error || !data || !data.session) {
      currentSession = null;
      currentProfile = null;
      return { session: null, user: null, profile: null };
    }

    currentSession = data.session;
    const profile = await ensureProfile(data.session.user);
    return {
      session: data.session,
      user: data.session.user,
      profile: profile
    };
  }

  async function logActivity(title, category, details) {
    const client = getClient();
    if (!client || !currentSession || !currentSession.user) return;
    try {
      await client.from('user_activities').insert({
        user_id: currentSession.user.id,
        title: title,
        category: category || 'بصيرة',
        details: details || {}
      });
    } catch (err) {
      console.warn('Activity log skipped:', err);
    }
  }

  // ========================================================================
  // نظام الإشعارات داخل التطبيق فقط (In-App Booking Status Notifications)
  // ========================================================================
  function getSeenStorageKey(userId) {
    return 'basira_seen_bookings_' + userId;
  }

  function loadSeenMap(userId) {
    try {
      const raw = localStorage.getItem(getSeenStorageKey(userId));
      return raw ? JSON.parse(raw) : {};
    } catch (_) {
      return {};
    }
  }

  function saveSeenMap(userId, map) {
    try {
      localStorage.setItem(getSeenStorageKey(userId), JSON.stringify(map));
    } catch (_) {
      // ignore storage quota errors
    }
  }

  function bookingSignature(b) {
    return [
      b.status || '',
      b.admin_note || '',
      b.booking_date || '',
      b.booking_time || '',
      b.updated_at || ''
    ].join('|');
  }

  function showGlobalInAppNotification(booking, onAcknowledge) {
    if (!booking) return;

    const statusLabel = getStatusLabel(booking.status);
    const noteText = booking.admin_note ? ' — ملاحظة الإدارة: ' + booking.admin_note : '';
    const messageText = 'تحديث حجز (' + (booking.service_title || 'موعد') + ') ليوم ' +
      (booking.booking_date || '') + ' الساعة ' + (booking.booking_time || '') +
      ': الحالة الآن «' + statusLabel + '»' + noteText;

    // إذا كنا في صفحة الأنشطة والحجوزات، حدّث شريط الإشعار المدمج فيها أيضاً
    const existingAlertBox = document.getElementById('inapp-alert');
    const existingAlertTxt = document.getElementById('inapp-alert-text');
    if (existingAlertBox && existingAlertTxt) {
      existingAlertTxt.textContent = messageText;
      existingAlertBox.classList.add('show');
      const closeBtn = document.getElementById('btn-close-alert');
      if (closeBtn && !closeBtn.dataset.basiraBound) {
        closeBtn.dataset.basiraBound = '1';
        closeBtn.addEventListener('click', function () {
          if (typeof onAcknowledge === 'function') onAcknowledge();
        });
      }
      return;
    }

    // في باقي الصفحات: شريط إشعار داخل التطبيق يظهر فقط عند وجود تحديث للحجز
    let container = document.getElementById('basiraInAppToastHost');
    if (!container) {
      container = document.createElement('div');
      container.id = 'basiraInAppToastHost';
      container.setAttribute('role', 'status');
      container.setAttribute('aria-live', 'polite');
      container.style.cssText = [
        'position:fixed',
        'top:14px',
        'left:50%',
        'transform:translateX(-50%)',
        'width:calc(100% - 24px)',
        'max-width:460px',
        'z-index:9999',
        'background:#ffffff',
        'border:1.5px solid rgba(155,28,99,0.32)',
        'border-right:5px solid #9b1c63',
        'border-radius:16px',
        'box-shadow:0 12px 28px rgba(155,28,99,0.2)',
        'padding:12px 14px',
        'direction:rtl',
        'font-family:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif',
        'color:#2d1b24'
      ].join(';');
      document.body.appendChild(container);
    }

    container.innerHTML =
      '<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px;">' +
        '<div style="flex:1;min-width:0;">' +
          '<div style="font-size:0.86rem;font-weight:800;color:#9b1c63;margin-bottom:3px;">إشعار تحديث الحجز</div>' +
          '<div style="font-size:0.83rem;line-height:1.55;color:#2d1b24;">' + escapeHTML(messageText) + '</div>' +
          '<div style="margin-top:8px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;">' +
            '<a href="activities.html" style="font-size:0.78rem;font-weight:800;color:#ffffff;background:#9b1c63;padding:5px 12px;border-radius:999px;text-decoration:none;">عرض حجوزاتي</a>' +
          '</div>' +
        '</div>' +
        '<button type="button" id="basiraInAppCloseBtn" aria-label="إغلاق الإشعار" style="border:none;background:#fde7f1;color:#9b1c63;width:28px;height:28px;border-radius:8px;font-weight:800;cursor:pointer;flex-shrink:0;">✕</button>' +
      '</div>';

    const closeToastBtn = document.getElementById('basiraInAppCloseBtn');
    if (closeToastBtn) {
      closeToastBtn.addEventListener('click', function () {
        if (typeof onAcknowledge === 'function') onAcknowledge();
        container.remove();
      });
    }
  }

  async function checkBookingUpdatesAndSubscribe(user) {
    const client = getClient();
    if (!client || !user) return;

    const { data: bookings, error } = await client
      .from('bookings')
      .select('*')
      .eq('user_id', user.id)
      .order('updated_at', { ascending: false });

    if (!error && Array.isArray(bookings)) {
      const seenMap = loadSeenMap(user.id);
      const changed = [];

      bookings.forEach(function (b) {
        const sig = bookingSignature(b);
        const prevSig = seenMap[b.id];
        if (prevSig === undefined) {
          // أول مرة على هذا الجهاز: نبّه فقط إذا كان الحجز قد تغيّر من الحالة الافتراضية أو به ملاحظة إدارة
          if (b.status !== 'pending' || (b.admin_note && b.admin_note.trim() !== '')) {
            changed.push(b);
          } else {
            seenMap[b.id] = sig;
          }
        } else if (prevSig !== sig) {
          changed.push(b);
        }
      });

      saveSeenMap(user.id, seenMap);

      if (changed.length > 0) {
        const latest = changed[0];
        showGlobalInAppNotification(latest, function () {
          const map = loadSeenMap(user.id);
          changed.forEach(function (item) {
            map[item.id] = bookingSignature(item);
          });
          saveSeenMap(user.id, map);
        });
      }
    }

    // الاشتراك اللحظي في تحديثات الحجوزات داخل التطبيق فقط
    if (bookingsRealtimeChannel) {
      client.removeChannel(bookingsRealtimeChannel);
      bookingsRealtimeChannel = null;
    }

    bookingsRealtimeChannel = client
      .channel('basira-user-bookings-' + user.id)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'bookings',
          filter: 'user_id=eq.' + user.id
        },
        async function (payload) {
          if (payload.eventType === 'UPDATE' && payload.new) {
            const updatedBooking = payload.new;
            showGlobalInAppNotification(updatedBooking, function () {
              const map = loadSeenMap(user.id);
              map[updatedBooking.id] = bookingSignature(updatedBooking);
              saveSeenMap(user.id, map);
            });
          }

          if (window.BasiraActivities) {
            await loadActivitiesPageData(user);
          }
        }
      )
      .subscribe();
  }

  // ========================================================================
  // ربط صفحة الحساب (account.html)
  // ========================================================================
  function isAccountPage() {
    return Boolean(document.getElementById('authForm') && document.getElementById('authCard'));
  }

  function renderSignedInAccountCard(user, profile) {
    const authCard = document.getElementById('authCard');
    const authBody = document.getElementById('authBody');
    const authTitle = document.getElementById('authTitle');
    const authSubtitle = document.getElementById('authSubtitle');
    const authForm = document.getElementById('authForm');
    const switchRow = authCard.querySelector('.switch-row');
    const divider = authCard.querySelector('.divider');
    const buttonsContainer = authCard.querySelector('.buttons-container');
    const statusToast = document.getElementById('statusToast');

    if (!authBody || !authTitle || !authSubtitle) return;

    const displayName = (profile && profile.full_name) ||
      (user.user_metadata && (user.user_metadata.full_name || user.user_metadata.name)) ||
      'عزيزتي الأم';

    authTitle.textContent = 'مرحباً، ' + displayName;
    authSubtitle.textContent = user.email || '';

    if (authForm) authForm.style.display = 'none';
    if (switchRow) switchRow.style.display = 'none';
    if (divider) divider.style.display = 'none';
    if (buttonsContainer) buttonsContainer.style.display = 'none';

    let sessionPanel = document.getElementById('basiraSessionPanel');
    if (!sessionPanel) {
      sessionPanel = document.createElement('div');
      sessionPanel.id = 'basiraSessionPanel';
      sessionPanel.className = 'buttons-container';
      authBody.insertBefore(sessionPanel, statusToast);
    }

    const isAdmin = profile && profile.role === 'admin';
    sessionPanel.innerHTML =
      '<a href="statistics.html" class="social-btn google-login-button" style="text-decoration:none;">بياناتي الشخصية ومعلومات الطفل</a>' +
      '<a href="activities.html" class="social-btn google-login-button" style="text-decoration:none;">أنشطتي وحجوزاتي</a>' +
      (isAdmin
        ? '<a href="basiradach.html" class="form-btn" style="text-align:center;text-decoration:none;display:block;">الدخول إلى لوحة تحكم الأدمن</a>'
        : '') +
      '<button type="button" class="form-btn" id="basiraLogoutBtn">تسجيل الخروج</button>';

    const logoutBtn = document.getElementById('basiraLogoutBtn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', async function () {
        const client = getClient();
        if (!client) return;
        logoutBtn.disabled = true;
        logoutBtn.textContent = 'جاري تسجيل الخروج...';
        await client.auth.signOut();
        currentSession = null;
        currentProfile = null;
        if (bookingsRealtimeChannel) {
          client.removeChannel(bookingsRealtimeChannel);
          bookingsRealtimeChannel = null;
        }
        sessionPanel.remove();
        if (authForm) authForm.style.display = 'flex';
        if (switchRow) switchRow.style.display = 'block';
        if (divider) divider.style.display = 'flex';
        if (buttonsContainer) buttonsContainer.style.display = 'flex';
        authTitle.textContent = 'مرحباً بعودتك';
        authSubtitle.textContent = 'سجّل دخولك لمتابعة نمو طفلك في بصيرة';
        if (statusToast) {
          statusToast.textContent = 'تم تسجيل الخروج بنجاح.';
          statusToast.classList.add('show');
        }
      });
    }
  }

  async function handleAuthSubmit(options) {
    const client = getClient();
    if (!client) return;
    const isSignUp = Boolean(options && options.isSignUp);
    const fullName = String((options && options.fullName) || '').trim();
    const email = String((options && options.email) || '').trim();
    const password = String((options && options.password) || '');
    const showMessage = (options && options.showMessage) || function () {};
    const submitBtn = document.getElementById('submitAuthBtn');

    if (!email || !password) {
      showMessage('يرجى إدخال البريد الإلكتروني وكلمة المرور.');
      return;
    }

    if (submitBtn) submitBtn.disabled = true;

    try {
      if (isSignUp) {
        const { data, error } = await client.auth.signUp({
          email: email,
          password: password,
          options: {
            data: {
              full_name: fullName
            }
          }
        });
        if (error) {
          showMessage(translateAuthError(error));
          return;
        }
        if (data && data.session && data.user) {
          currentSession = data.session;
          const profile = await ensureProfile(data.user);
          await logActivity('تسجيل حساب جديد', 'الحساب', { method: 'email' });
          showMessage('تم إنشاء حسابك وتفعيله بنجاح! مرحباً بك في بصيرة.');
          renderSignedInAccountCard(data.user, profile);
          await checkBookingUpdatesAndSubscribe(data.user);
        } else {
          showMessage('تم إنشاء الحساب! يرجى فحص بريدك الإلكتروني لتأكيد التسجيل ثم تسجيل الدخول.');
        }
      } else {
        const { data, error } = await client.auth.signInWithPassword({
          email: email,
          password: password
        });
        if (error) {
          showMessage(translateAuthError(error));
          return;
        }
        if (data && data.session && data.user) {
          currentSession = data.session;
          const profile = await ensureProfile(data.user);
          await logActivity('تسجيل الدخول إلى بصيرة', 'الحساب', { method: 'email' });
          showMessage('تم تسجيل الدخول بنجاح! مرحباً بك.');
          renderSignedInAccountCard(data.user, profile);
          await checkBookingUpdatesAndSubscribe(data.user);
        }
      }
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  }

  async function handleGoogleLogin(showMessage) {
    const client = getClient();
    if (!client) return;
    const redirectTo = window.location.origin + window.location.pathname;
    const { error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: redirectTo
      }
    });
    if (error && typeof showMessage === 'function') {
      showMessage(translateAuthError(error));
    }
  }

  async function handleAppleLogin(showMessage) {
    const client = getClient();
    if (!client) return;
    const redirectTo = window.location.origin + window.location.pathname;
    const { error } = await client.auth.signInWithOAuth({
      provider: 'apple',
      options: {
        redirectTo: redirectTo
      }
    });
    if (error && typeof showMessage === 'function') {
      showMessage(translateAuthError(error));
    }
  }

  async function handleForgotPassword(email, showMessage) {
    const client = getClient();
    if (!client) return;
    const redirectTo = window.location.origin + window.location.pathname;
    const { error } = await client.auth.resetPasswordForEmail(email, {
      redirectTo: redirectTo
    });
    if (error) {
      showMessage(translateAuthError(error));
      return;
    }
    showMessage('تم إرسال رابط استعادة كلمة المرور إلى بريدك الإلكتروني: ' + email);
  }

  // ========================================================================
  // ربط صفحة بياناتي الشخصية (statistics.html)
  // ========================================================================
  function isStatisticsPage() {
    return Boolean(document.getElementById('momPanel') && document.getElementById('ageStagesGrid'));
  }

  async function initStatisticsPage(user, profile) {
    const saveToast = document.getElementById('saveToast');
    if (!user) {
      if (saveToast) {
        saveToast.innerHTML = 'سجّلي الدخول عبر <a href="account.html" style="color:#9b1c63;font-weight:800;">حسابي</a> لحفظ بياناتك واسترجاعها تلقائياً.';
        saveToast.classList.add('show');
      }
      return;
    }

    const p = profile || {};
    const setVal = function (id, val) {
      const el = document.getElementById(id);
      if (el && val !== undefined && val !== null && val !== '') {
        el.value = String(val);
      }
    };

    setVal('inputName', p.full_name || (user.user_metadata && (user.user_metadata.full_name || user.user_metadata.name)));
    setVal('inputPhone', p.phone);
    setVal('inputAge', p.age);
    setVal('inputEmail', p.email || user.email);
    setVal('inputMarital', p.marital_status);
    setVal('inputChildrenPreset', p.children_preset);
    setVal('inputChildrenAges', p.children_ages);
    setVal('inputChildrenManualNote', p.children_manual_note);
    setVal('inputEduCustom', p.education_custom);

    const eduLevelEl = document.getElementById('inputEduLevel');
    const eduYearEl = document.getElementById('inputEduYear');
    if (eduLevelEl && p.education_level) {
      eduLevelEl.value = p.education_level;
      eduLevelEl.dispatchEvent(new Event('change'));
      if (eduYearEl && p.education_year) {
        const hasOpt = Array.from(eduYearEl.options).some(function (o) { return o.value === p.education_year; });
        if (!hasOpt) {
          const opt = document.createElement('option');
          opt.value = p.education_year;
          opt.textContent = p.education_year;
          eduYearEl.appendChild(opt);
        }
        eduYearEl.value = p.education_year;
      }
    }

    if (p.child_age_stage) {
      const stageBtns = document.querySelectorAll('.age-stage-btn');
      stageBtns.forEach(function (btn) {
        const matched = btn.getAttribute('data-stage') === p.child_age_stage;
        btn.classList.toggle('selected', matched);
        if (matched) {
          const titleEl = document.getElementById('stageSummaryTitle');
          const descEl = document.getElementById('stageSummaryDesc');
          if (titleEl) titleEl.textContent = btn.getAttribute('data-title') || '';
          if (descEl) descEl.textContent = btn.getAttribute('data-desc') || '';
        }
      });
    }
  }

  async function saveProfileData(payload) {
    const client = getClient();
    const saveToast = document.getElementById('saveToast');
    const showToast = function (html, isHtml) {
      if (!saveToast) return;
      if (isHtml) saveToast.innerHTML = html;
      else saveToast.textContent = html;
      saveToast.classList.remove('show');
      void saveToast.offsetWidth;
      saveToast.classList.add('show');
    };

    if (!client) return;
    if (!currentSession || !currentSession.user) {
      await getSessionAndProfile();
    }
    if (!currentSession || !currentSession.user) {
      showToast('يرجى <a href="account.html" style="color:#9b1c63;font-weight:800;">تسجيل الدخول</a> أولاً لحفظ بياناتك في حسابك.', true);
      return;
    }

    const user = currentSession.user;
    const parsedAge = payload.age ? parseInt(payload.age, 10) : null;
    const record = {
      id: user.id,
      full_name: payload.full_name || '',
      phone: payload.phone || '',
      age: Number.isFinite(parsedAge) ? parsedAge : null,
      email: payload.email || user.email || '',
      marital_status: payload.marital_status || '',
      children_preset: payload.children_preset || '',
      children_ages: payload.children_ages || '',
      children_manual_note: payload.children_manual_note || '',
      education_level: payload.education_level || '',
      education_year: payload.education_year || '',
      education_custom: payload.education_custom || ''
    };

    const { data, error } = await client
      .from('profiles')
      .update(record)
      .eq('id', user.id)
      .select('*')
      .single();

    if (error) {
      showToast('تعذّر حفظ البيانات: ' + error.message, false);
      return;
    }

    currentProfile = data;
    await logActivity('تحديث بياناتي الشخصية', 'الملف الشخصي', {
      children_preset: record.children_preset
    });
    showToast('تم حفظ بياناتك في حسابك بنجاح.', false);
  }

  async function saveAgeStage(stageValue, stageTitle) {
    const client = getClient();
    if (!client) return;
    if (!currentSession || !currentSession.user) {
      await getSessionAndProfile();
    }
    if (!currentSession || !currentSession.user) return;
    const { data, error } = await client
      .from('profiles')
      .update({ child_age_stage: stageValue })
      .eq('id', currentSession.user.id)
      .select('*')
      .single();
    if (!error && data) {
      currentProfile = data;
      await logActivity('تحديد مرحلة نمو الطفل: ' + (stageTitle || stageValue), 'نمو الطفل', {
        stage: stageValue
      });
    }
  }

  // ========================================================================
  // ربط صفحة حجز المواعيد (reservation.html)
  // ========================================================================
  async function createBooking(bookingPayload) {
    const client = getClient();
    const bookingNote = document.getElementById('bookingNote');
    const confirmBtn = document.getElementById('confirmBookingBtn');

    if (!client) return;
    if (!currentSession || !currentSession.user) {
      await getSessionAndProfile();
    }
    if (!currentSession || !currentSession.user) {
      if (bookingNote) {
        bookingNote.innerHTML = 'لتأكيد الحجز وحفظه في حسابك، يرجى <a href="account.html" style="color:#9b1c63;font-weight:800;">تسجيل الدخول أولاً</a>.';
      }
      return;
    }

    if (confirmBtn) confirmBtn.disabled = true;

    try {
      const user = currentSession.user;
      const insertRow = {
        user_id: user.id,
        booking_date: bookingPayload.booking_date,
        booking_time: bookingPayload.booking_time,
        service_type: bookingPayload.service_type,
        service_title: bookingPayload.service_title,
        notes: bookingPayload.notes || '',
        status: 'pending'
      };

      const { data, error } = await client
        .from('bookings')
        .insert(insertRow)
        .select('*')
        .single();

      if (error) {
        if (bookingNote) bookingNote.textContent = 'تعذّر إرسال الحجز: ' + error.message;
        return;
      }

      // تسجيل التوقيع الابتدائي كمرئي حتى لا يظهر إشعار فوري عن الحجز الجديد نفسه
      if (data) {
        const map = loadSeenMap(user.id);
        map[data.id] = bookingSignature(data);
        saveSeenMap(user.id, map);
      }

      await logActivity(
        'حجز موعد: ' + bookingPayload.service_title,
        'الحجوزات',
        { booking_date: bookingPayload.booking_date, booking_time: bookingPayload.booking_time }
      );

      if (bookingNote) {
        bookingNote.innerHTML =
          'تم إرسال طلب الحجز (' + escapeHTML(bookingPayload.service_title) + ') ليوم ' +
          escapeHTML(bookingPayload.display_date) + ' الساعة ' + escapeHTML(bookingPayload.booking_time) +
          ' — الحالة: <strong>قيد المراجعة</strong>. <a href="activities.html" style="color:#9b1c63;font-weight:800;">متابعة حجوزاتي</a>';
      }
    } finally {
      if (confirmBtn) confirmBtn.disabled = false;
    }
  }

  // ========================================================================
  // ربط صفحة أنشطتي وحجوزاتي (activities.html)
  // ========================================================================
  async function loadActivitiesPageData(user) {
    const client = getClient();
    if (!client || !window.BasiraActivities) return;

    if (!user) {
      window.BasiraActivities.setBookings([]);
      window.BasiraActivities.setActivities([]);
      const syncLabel = document.getElementById('header-sync-status');
      if (syncLabel) {
        syncLabel.innerHTML = 'يرجى <a href="account.html" style="color:#9b1c63;font-weight:800;">تسجيل الدخول</a> لعرض حجوزاتك وأنشطتك.';
      }
      return;
    }

    const [bookingsRes, activitiesRes] = await Promise.all([
      client
        .from('bookings')
        .select('*')
        .eq('user_id', user.id)
        .order('booking_date', { ascending: false })
        .order('created_at', { ascending: false }),
      client
        .from('user_activities')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(50)
    ]);

    if (!bookingsRes.error && Array.isArray(bookingsRes.data)) {
      window.BasiraActivities.setBookings(bookingsRes.data);
    }

    if (!activitiesRes.error && Array.isArray(activitiesRes.data)) {
      const formattedActs = activitiesRes.data.map(function (a) {
        return {
          id: a.id,
          title: a.title,
          category: a.category,
          created_at: formatArabicDateTime(a.created_at)
        };
      });
      window.BasiraActivities.setActivities(formattedActs);
    }
  }

  async function cancelMyBooking(bookingId) {
    const client = getClient();
    if (!client || !bookingId) return { ok: false };
    if (!currentSession || !currentSession.user) {
      await getSessionAndProfile();
    }
    if (!currentSession || !currentSession.user) return { ok: false };

    const user = currentSession.user;
    const { data, error } = await client
      .from('bookings')
      .update({ status: 'cancelled' })
      .eq('id', bookingId)
      .eq('user_id', user.id)
      .select('*')
      .single();

    if (error) {
      if (window.BasiraActivities) {
        const box = document.getElementById('inapp-alert');
        const txt = document.getElementById('inapp-alert-text');
        if (box && txt) {
          txt.textContent = 'تعذّر إلغاء الحجز: ' + error.message;
          box.classList.add('show');
        }
      }
      return { ok: false, error: error };
    }

    if (data) {
      const map = loadSeenMap(user.id);
      map[data.id] = bookingSignature(data);
      saveSeenMap(user.id, map);
      await logActivity('إلغاء حجز: ' + (data.service_title || 'موعد'), 'الحجوزات', {
        booking_id: data.id,
        booking_date: data.booking_date
      });
    }

    await loadActivitiesPageData(user);
    const box = document.getElementById('inapp-alert');
    const txt = document.getElementById('inapp-alert-text');
    if (box && txt) {
      txt.textContent = 'تم إلغاء الحجز بناءً على طلبك.';
      box.classList.add('show');
    }
    return { ok: true };
  }

  async function deleteMyActivity(activityId) {
    const client = getClient();
    if (!client || !activityId) return { ok: false };
    if (!currentSession || !currentSession.user) {
      await getSessionAndProfile();
    }
    if (!currentSession || !currentSession.user) return { ok: false };

    const user = currentSession.user;
    const { error } = await client
      .from('user_activities')
      .delete()
      .eq('id', activityId)
      .eq('user_id', user.id);

    if (error) {
      const box = document.getElementById('inapp-alert');
      const txt = document.getElementById('inapp-alert-text');
      if (box && txt) {
        txt.textContent = 'تعذّر حذف النشاط: ' + error.message;
        box.classList.add('show');
      }
      return { ok: false, error: error };
    }

    await loadActivitiesPageData(user);
    return { ok: true };
  }

  // ========================================================================
  // ربط صفحات المنشورات والمحتوى (mom2.html و kids2.html)
  // ========================================================================
  function mapPostRowForUI(row) {
    const imgs = Array.isArray(row.images) ? row.images.filter(Boolean) : [];
    return {
      id: row.id,
      title: row.title || '',
      date: formatArabicDate(row.published_at || row.created_at),
      excerpt: row.excerpt || '',
      body: row.body || '',
      images: imgs
    };
  }

  async function loadPostsForPage(pageType) {
    const client = getClient();
    if (!client) return;

    const { data, error } = await client
      .from('posts')
      .select('*')
      .eq('page_type', pageType)
      .eq('is_published', true)
      .eq('status', 'published')
      .order('published_at', { ascending: false })
      .order('created_at', { ascending: false });

    if (error || !Array.isArray(data)) {
      console.warn('Error loading posts:', error && error.message);
      return;
    }

    const grouped = {};
    if (pageType === 'mom2') {
      grouped.physical = [];
      grouped.emotional = [];
      grouped.cognitive = [];
      grouped.social = [];
    } else if (pageType === 'kids2') {
      grouped.growth = [];
      grouped.activities = [];
      grouped.safety = [];
      grouped.faq = [];
    }

    data.forEach(function (row) {
      if (!grouped[row.section_key]) grouped[row.section_key] = [];
      grouped[row.section_key].push(mapPostRowForUI(row));
    });

    if (pageType === 'mom2' && window.BasiraMom2) {
      Object.keys(grouped).forEach(function (axisKey) {
        window.BasiraMom2.setAxisPosts(axisKey, grouped[axisKey]);
      });
    } else if (pageType === 'kids2' && window.BasiraKids2) {
      Object.keys(grouped).forEach(function (secKey) {
        window.BasiraKids2.setSectionPosts(secKey, grouped[secKey]);
      });
    }
  }

  function subscribePostsRealtime(pageType) {
    const client = getClient();
    if (!client) return;
    if (postsRealtimeChannel) {
      client.removeChannel(postsRealtimeChannel);
      postsRealtimeChannel = null;
    }
    postsRealtimeChannel = client
      .channel('basira-posts-' + pageType)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'posts',
          filter: 'page_type=eq.' + pageType
        },
        function () {
          loadPostsForPage(pageType);
        }
      )
      .subscribe();
  }

  // ========================================================================
  // ربط صفحة الإعدادات (settings.html)
  // ========================================================================
  function isSettingsPage() {
    return Boolean(document.querySelector('.settings-page') && document.querySelector('.switch-toggle input[type="checkbox"]'));
  }

  async function initSettingsPage(user, profile) {
    const toggle = document.querySelector('.switch-toggle input[type="checkbox"]');
    if (!toggle) return;

    const localKey = 'basira_daily_reminders';
    if (profile && typeof profile.daily_reminders === 'boolean') {
      toggle.checked = profile.daily_reminders;
      localStorage.setItem(localKey, String(profile.daily_reminders));
    } else {
      const saved = localStorage.getItem(localKey);
      if (saved !== null) toggle.checked = saved === 'true';
    }

    toggle.addEventListener('change', async function () {
      const val = Boolean(toggle.checked);
      localStorage.setItem(localKey, String(val));
      const client = getClient();
      if (client && user) {
        await client.from('profiles').update({ daily_reminders: val }).eq('id', user.id);
        await logActivity(
          val ? 'تفعيل تذكيرات المتابعة اليومية' : 'إيقاف تذكيرات المتابعة اليومية',
          'الإعدادات',
          { daily_reminders: val }
        );
      }
    });
  }

  // ========================================================================
  // التهيئة العامة عند تحميل أي صفحة
  // ========================================================================
  async function bootstrap() {
    registerServiceWorker();
    renderInstallPromptCard();
    const client = getClient();
    if (!client) return;

    const { session, user, profile } = await getSessionAndProfile();

    if (user) {
      checkBookingUpdatesAndSubscribe(user);
    }

    if (isAccountPage() && user) {
      renderSignedInAccountCard(user, profile);
    }

    if (isStatisticsPage()) {
      await initStatisticsPage(user, profile);
    }

    if (isSettingsPage()) {
      await initSettingsPage(user, profile);
    }

    if (window.BasiraActivities) {
      await loadActivitiesPageData(user);
    }

    if (window.BasiraMom2) {
      await loadPostsForPage('mom2');
      subscribePostsRealtime('mom2');
    }

    if (window.BasiraKids2) {
      await loadPostsForPage('kids2');
      subscribePostsRealtime('kids2');
    }

    // متابعة تغيّر حالة الجلسة (مثلاً بعد العودة من Google OAuth)
    client.auth.onAuthStateChange(async function (event, newSession) {
      currentSession = newSession || null;
      if (event === 'SIGNED_IN' && newSession && newSession.user) {
        const prof = await ensureProfile(newSession.user);
        if (isAccountPage()) {
          renderSignedInAccountCard(newSession.user, prof);
        }
        if (isStatisticsPage()) {
          await initStatisticsPage(newSession.user, prof);
        }
        if (window.BasiraActivities) {
          await loadActivitiesPageData(newSession.user);
        }
        await checkBookingUpdatesAndSubscribe(newSession.user);
      } else if (event === 'SIGNED_OUT') {
        currentProfile = null;
      }
    });
  }

  window.BasiraApp = {
    SUPABASE_URL: SUPABASE_URL,
    SUPABASE_ANON_KEY: SUPABASE_ANON_KEY,
    STATUS_LABELS: STATUS_LABELS,
    getClient: getClient,
    getSessionAndProfile: getSessionAndProfile,
    ensureProfile: ensureProfile,
    logActivity: logActivity,
    getStatusLabel: getStatusLabel,
    formatArabicDate: formatArabicDate,
    formatArabicDateTime: formatArabicDateTime,
    escapeHTML: escapeHTML,
    handleAuthSubmit: handleAuthSubmit,
    handleGoogleLogin: handleGoogleLogin,
    handleAppleLogin: handleAppleLogin,
    handleForgotPassword: handleForgotPassword,
    saveProfileData: saveProfileData,
    saveAgeStage: saveAgeStage,
    createBooking: createBooking,
    loadActivitiesPageData: loadActivitiesPageData,
    cancelMyBooking: cancelMyBooking,
    deleteMyActivity: deleteMyActivity,
    loadPostsForPage: loadPostsForPage
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})();
