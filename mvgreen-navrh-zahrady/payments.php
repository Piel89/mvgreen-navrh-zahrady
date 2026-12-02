<?php
/**
 * MVGreen – placené AI návrhy pro veřejnost (bez účtu).
 *
 * Tok: návštěvník zadá e-mail → vytvoří se platba u GoPay → po zaplacení GoPay
 * zavolá notifikaci → server si stav platby VŽDY ověří zpět u GoPay (notifikace
 * sama o sobě není důvěryhodná, nemá podpis) → teprve pak se aktivuje kód a
 * pošle e-mailem. Kód pak návštěvník zadá v návrháři místo přihlášení správce.
 *
 * Nastavení (wp-config.php):
 *   define('MVGREEN_GOPAY_CLIENT_ID', '...');
 *   define('MVGREEN_GOPAY_CLIENT_SECRET', '...');
 *   define('MVGREEN_GOPAY_GOID', '...');
 *   define('MVGREEN_GOPAY_SANDBOX', true); // false až na ostro
 */
if (!defined('ABSPATH')) exit;

/**
 * Balíčky, co se dá koupit. 'grants' říká, co kód po zaplacení odemyká:
 *  - 'design' = jedno vygenerování AI návrhu zahrady (čerpá se, stojí nás OpenAI volání)
 *  - 'care'   = roční plán hnojení a péče o zahradu (deterministický výpočet, nic nás nestojí,
 *               takže se nečerpá jako "použití" - jen se kontroluje, že kód tento grant má)
 * 'bundle' dává oba zvýhodněně (549 Kč místo 89+499=588 Kč, úspora 39 Kč).
 * 2026-11-16 Martin: "cenu určitě zvedni 499 Kč" (konkurence sena.cz má plán za 1 495 Kč); balíček musí být dražší než samotný plán.
 */
function mvgreen_packages() {
    return [
        'design' => ['uses' => 1, 'price' => 89,  'label' => '1 AI návrh zahrady (jako od zahradního architekta)', 'grants' => ['design']],
        'care'   => ['uses' => 1, 'price' => 499,  'label' => 'Roční plán hnojení a péče o zahradu', 'grants' => ['care']],
        'bundle' => ['uses' => 1, 'price' => 549, 'label' => 'AI návrh zahrady + roční plán péče (zvýhodněně)', 'grants' => ['design', 'care']],
    ];
}

function mvgreen_package($id) {
    $packages = mvgreen_packages();
    return isset($packages[$id]) ? $packages[$id] : null;
}

/** Uloží, co kód odemyká (čárkou oddělený seznam grantů z balíčku). */
function mvgreen_store_grants($post_id, $package) {
    update_post_meta($post_id, '_mvg_grants', implode(',', $package['grants']));
}

/** Seznam grantů kódu (prázdné pole pro starší kódy bez meta - bezpečný default, ne přístup navíc). */
function mvgreen_code_grants($post) {
    $raw = get_post_meta($post->ID, '_mvg_grants', true);
    if ($raw === '') return [];
    return array_filter(array_map('trim', explode(',', (string) $raw)));
}

/** Obsahuje objednávka (podle ID příspěvku) daný grant? Bez ohledu na stav platby – jen pro výběr textu e-mailu a návratu. */
function mvgreen_code_has_grant_post($post_id, $grant) {
    $post = get_post($post_id);
    return $post ? in_array($grant, mvgreen_code_grants($post), true) : false;
}

/** True jen když je kód zaplacený A obsahuje daný grant ('design' nebo 'care'). */
function mvgreen_code_has_grant($code, $grant) {
    $post = mvgreen_find_code_post($code);
    if (!$post) return false;
    if (get_post_meta($post->ID, '_mvg_status', true) !== 'paid') return false;
    return in_array($grant, mvgreen_code_grants($post), true);
}

/* ---------------------------------------------------------------------- *
 * Uložení kódu: vlastní typ příspěvku, název příspěvku = kód.
 * ---------------------------------------------------------------------- */

add_action('init', function () {
    register_post_type('mvgreen_kod', [
        'labels' => [
            'name' => 'Kódy návrhů',
            'singular_name' => 'Kód návrhu',
            'menu_name' => 'Kódy návrhů',
            'all_items' => 'Všechny kódy',
            'edit_item' => 'Kód návrhu',
            'not_found' => 'Zatím žádné kódy',
        ],
        'public' => false,
        'show_ui' => true,
        'show_in_menu' => true,
        'menu_position' => 27,
        'menu_icon' => 'dashicons-tickets-alt',
        'supports' => ['title'],
        'capability_type' => 'post',
        'capabilities' => ['create_posts' => 'do_not_allow'],
        'map_meta_cap' => true,
    ]);
});

/** Kód čitelný pro člověka, bez matoucích znaků (0/O, 1/I/L). ~50 bitů entropie. */
function mvgreen_generate_code() {
    $alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    $raw = '';
    for ($i = 0; $i < 10; $i++) $raw .= $alphabet[random_int(0, strlen($alphabet) - 1)];
    return substr($raw, 0, 5) . '-' . substr($raw, 5, 5);
}

function mvgreen_generate_unique_code() {
    for ($i = 0; $i < 8; $i++) {
        $code = mvgreen_generate_code();
        if (!mvgreen_find_code_post($code)) return $code;
    }
    return mvgreen_generate_code() . '-' . wp_generate_password(4, false, false);
}

/** Přesná shoda na název příspěvku (WP_Query ji interně parametrizuje – bezpečné). */
function mvgreen_find_code_post($code) {
    $code = strtoupper(trim((string) $code));
    if (!preg_match('~^[A-Z0-9]{5}-[A-Z0-9]{4,9}$~', $code)) return null;
    $found = get_posts(['post_type' => 'mvgreen_kod', 'title' => $code, 'post_status' => 'any', 'numberposts' => 1]);
    return $found ? $found[0] : null;
}

/**
 * Atomicky odečte jedno použití kódu (ošetřuje souběh dvou paralelních požadavků
 * se stejným kódem – jediný UPDATE s podmínkou meta_value > 0, žádné čtení-pak-zápis).
 * Vrací ID příspěvku při úspěchu, jinak WP_Error.
 */
function mvgreen_redeem_code_use($code) {
    global $wpdb;
    $post = mvgreen_find_code_post($code);
    if (!$post) return new WP_Error('invalid', 'Neplatný kód.');
    if (get_post_meta($post->ID, '_mvg_status', true) !== 'paid') return new WP_Error('invalid', 'Kód ještě není aktivní nebo byl zrušen.');
    $updated = $wpdb->query($wpdb->prepare(
        "UPDATE {$wpdb->postmeta} SET meta_value = meta_value - 1 WHERE post_id = %d AND meta_key = %s AND meta_value > 0",
        $post->ID, '_mvg_uses_left'
    ));
    if (!$updated) return new WP_Error('exhausted', 'Tento kód je už vyčerpaný.');
    return (int) $post->ID;
}

/**
 * Vrátí jedno použití kódu zpět (2026-11-07, Martin: zákazník nesmí přijít o zaplacený kód, když AI
 * selže dřív, než dostal jakýkoliv návrh). Protějšek mvgreen_redeem_code_use – stejně atomicky, jeden
 * UPDATE, a nikdy nad původní počet zakoupených použití (_mvg_uses_total), takže ani opakované volání
 * nemůže kódu přidat víc, než kolik bylo zaplaceno. Volá se jen z míst, kde je jisté, že zákazník
 * z tohoto použití nedostal žádný obrázek (viz mvgreen_refund_job_code v hlavním souboru pluginu).
 */
function mvgreen_refund_code_use($post_id) {
    global $wpdb;
    $post_id = (int) $post_id;
    if ($post_id <= 0 || get_post_type($post_id) !== 'mvgreen_kod') return false;
    $total = (int) get_post_meta($post_id, '_mvg_uses_total', true);
    if ($total <= 0) return false;
    $updated = $wpdb->query($wpdb->prepare(
        "UPDATE {$wpdb->postmeta} SET meta_value = meta_value + 1 WHERE post_id = %d AND meta_key = %s AND meta_value < %d",
        $post_id, '_mvg_uses_left', $total
    ));
    wp_cache_delete($post_id, 'post_meta');
    return (bool) $updated;
}

/** Omezení počtu pokusů na IP – proti zkoušení kódů naslepo. */
function mvgreen_code_rate_limited() {
    $ip = isset($_SERVER['REMOTE_ADDR']) ? sanitize_text_field(wp_unslash($_SERVER['REMOTE_ADDR'])) : 'x';
    $key = 'mvgreen_kod_rl_' . md5($ip);
    $count = (int) get_transient($key);
    if ($count >= 20) return true;
    set_transient($key, $count + 1, HOUR_IN_SECONDS);
    return false;
}

/* ---------------------------------------------------------------------- *
 * GoPay REST API v3
 * ---------------------------------------------------------------------- */

function mvgreen_gopay_configured() {
    return defined('MVGREEN_GOPAY_CLIENT_ID') && MVGREEN_GOPAY_CLIENT_ID
        && defined('MVGREEN_GOPAY_CLIENT_SECRET') && MVGREEN_GOPAY_CLIENT_SECRET
        && defined('MVGREEN_GOPAY_GOID') && MVGREEN_GOPAY_GOID;
}

function mvgreen_gopay_sandbox() {
    return defined('MVGREEN_GOPAY_SANDBOX') && MVGREEN_GOPAY_SANDBOX;
}

function mvgreen_gopay_base() {
    return mvgreen_gopay_sandbox() ? 'https://gw.sandbox.gopay.com/api' : 'https://gate.gopay.cz/api';
}

/** OAuth2 client_credentials token, krátce kešovaný v transientu. */
function mvgreen_gopay_token() {
    if (!mvgreen_gopay_configured()) return false;
    $cached = get_transient('mvgreen_gopay_token');
    if ($cached) return $cached;
    $response = wp_remote_post(mvgreen_gopay_base() . '/oauth2/token', [
        'headers' => [
            'Authorization' => 'Basic ' . base64_encode(MVGREEN_GOPAY_CLIENT_ID . ':' . MVGREEN_GOPAY_CLIENT_SECRET),
            'Content-Type' => 'application/x-www-form-urlencoded',
            'Accept' => 'application/json',
        ],
        'body' => 'grant_type=client_credentials&scope=payment-all',
        'timeout' => 20,
    ]);
    if (is_wp_error($response) || wp_remote_retrieve_response_code($response) !== 200) return false;
    $json = json_decode(wp_remote_retrieve_body($response), true);
    if (empty($json['access_token'])) return false;
    $ttl = isset($json['expires_in']) ? max(60, (int) $json['expires_in'] - 120) : 1500;
    set_transient('mvgreen_gopay_token', $json['access_token'], $ttl);
    return $json['access_token'];
}

/**
 * Vytvoří platbu u GoPay. Vrací pole s 'id' a 'gw_url', nebo WP_Error.
 * $back_url se vrátí zpátky v return_url jako parametr: po zaplacení GoPay přesměruje
 * prohlížeč zpět na náš web, ale "referer" v tu chvíli ukazuje na GoPay, ne na naši
 * stránku – proto se cílová adresa posílá GoPay předem v URL, ne přes wp_get_referer().
 */
function mvgreen_gopay_create_payment($amount_kc, $order_number, $email, $description, $back_url = '') {
    $token = mvgreen_gopay_token();
    if (!$token) return new WP_Error('gopay_auth', 'Platební bránu se nepodařilo kontaktovat.');
    $return_url = admin_url('admin-post.php?action=mvgreen_gopay_return');
    if ($back_url) $return_url = add_query_arg('mvg_back', rawurlencode($back_url), $return_url);
    $payload = [
        'target' => ['type' => 'ACCOUNT', 'goid' => MVGREEN_GOPAY_GOID],
        'amount' => (int) round($amount_kc * 100),
        'currency' => 'CZK',
        'order_number' => $order_number,
        'order_description' => $description,
        'items' => [['name' => $description, 'amount' => (int) round($amount_kc * 100), 'count' => 1]],
        'callback' => [
            'return_url' => $return_url,
            'notification_url' => admin_url('admin-post.php?action=mvgreen_gopay_notify'),
        ],
        'lang' => 'CS',
    ];
    if ($email) $payload['payer'] = ['contact' => ['email' => $email]];
    $response = wp_remote_post(mvgreen_gopay_base() . '/payments/payment', [
        'headers' => ['Authorization' => 'Bearer ' . $token, 'Content-Type' => 'application/json', 'Accept' => 'application/json'],
        'body' => wp_json_encode($payload), 'timeout' => 30,
    ]);
    if (is_wp_error($response)) return new WP_Error('gopay_http', 'Spojení s platební bránou selhalo.');
    $status = wp_remote_retrieve_response_code($response);
    $json = json_decode(wp_remote_retrieve_body($response), true);
    if ($status < 200 || $status >= 300 || empty($json['id']) || empty($json['gw_url'])) {
        return new WP_Error('gopay_create', 'Platbu se nepodařilo vytvořit.');
    }
    return ['id' => (string) $json['id'], 'gw_url' => $json['gw_url']];
}

/** Autoritativní dotaz na stav platby – nikdy nevěřit datům z notifikace samotné. */
function mvgreen_gopay_payment_status($gopay_id) {
    $token = mvgreen_gopay_token();
    if (!$token) return new WP_Error('gopay_auth', 'Platební bránu se nepodařilo kontaktovat.');
    $response = wp_remote_get(mvgreen_gopay_base() . '/payments/payment/' . rawurlencode($gopay_id), [
        'headers' => ['Authorization' => 'Bearer ' . $token, 'Accept' => 'application/json'],
        'timeout' => 20,
    ]);
    if (is_wp_error($response) || wp_remote_retrieve_response_code($response) !== 200) {
        return new WP_Error('gopay_status', 'Stav platby se nepodařilo ověřit.');
    }
    $json = json_decode(wp_remote_retrieve_body($response), true);
    if (!is_array($json) || empty($json['state'])) return new WP_Error('gopay_status', 'Neplatná odpověď brány.');
    return $json;
}

/* ---------------------------------------------------------------------- *
 * Stripe Checkout (REST API bez knihovny)
 * Martin 2026-11-17: „doporuč mi nějakou platební bránu, když GoPay tak trvá, nejlépe zdarma“ →
 * Stripe: bez měsíčního poplatku, platí se jen z prodeje. Když je Stripe nastavený, má přednost
 * před GoPay. Klíče zadává majitel v Nastavení → MVGreen AI (konstanty ve wp-config mají přednost).
 * Zákazník platí na stránce Stripe (přesměrování), náš web se ke Stripe z prohlížeče nepřipojuje.
 * ---------------------------------------------------------------------- */

function mvgreen_stripe_secret() {
    if (defined('MVGREEN_STRIPE_SECRET_KEY') && MVGREEN_STRIPE_SECRET_KEY) return MVGREEN_STRIPE_SECRET_KEY;
    return (string) get_option('mvgreen_stripe_secret_key', '');
}

function mvgreen_stripe_webhook_secret() {
    if (defined('MVGREEN_STRIPE_WEBHOOK_SECRET') && MVGREEN_STRIPE_WEBHOOK_SECRET) return MVGREEN_STRIPE_WEBHOOK_SECRET;
    return (string) get_option('mvgreen_stripe_webhook_secret', '');
}

function mvgreen_stripe_configured() {
    return (bool) preg_match('~^(sk|rk)_(test|live)_~', mvgreen_stripe_secret());
}

/** Testovací klíč (sk_test_ / rk_test_) = žádné skutečné peníze. */
function mvgreen_stripe_test_mode() {
    return (bool) preg_match('~^(sk|rk)_test_~', mvgreen_stripe_secret());
}

/** Která brána se použije: 'stripe', 'gopay', nebo '' (platby nespuštěné). */
function mvgreen_pay_provider() {
    if (mvgreen_stripe_configured()) return 'stripe';
    if (mvgreen_gopay_configured()) return 'gopay';
    return '';
}

/** Jsou platby jen testovací (bez skutečných peněz)? – pro správcovskou simulaci. */
function mvgreen_pay_test_mode() {
    $p = mvgreen_pay_provider();
    if ($p === 'stripe') return mvgreen_stripe_test_mode();
    if ($p === 'gopay') return mvgreen_gopay_sandbox();
    return true;
}

function mvgreen_stripe_request($method, $path, $params = []) {
    $args = [
        'method' => $method,
        'headers' => ['Authorization' => 'Bearer ' . mvgreen_stripe_secret()],
        'timeout' => 30,
    ];
    if ($method === 'POST') {
        $args['headers']['Content-Type'] = 'application/x-www-form-urlencoded';
        $args['body'] = http_build_query($params, '', '&');
    }
    $response = wp_remote_request('https://api.stripe.com/v1/' . $path, $args);
    if (is_wp_error($response)) return new WP_Error('stripe_http', 'Spojení s platební bránou selhalo.');
    $code = wp_remote_retrieve_response_code($response);
    $json = json_decode(wp_remote_retrieve_body($response), true);
    if ($code < 200 || $code >= 300 || !is_array($json)) {
        $detail = is_array($json) && isset($json['error']['message']) ? $json['error']['message'] : ('HTTP ' . $code);
        error_log('MVGreen Stripe: ' . $path . ' – ' . $detail); // do logu serveru, zákazník vidí jen obecnou chybu
        return new WP_Error('stripe_api', 'Platební brána odmítla požadavek.');
    }
    return $json;
}

/** Vytvoří Checkout Session. Vrací ['id','url'] nebo WP_Error. */
function mvgreen_stripe_create_session($post_id, $amount_kc, $order_number, $email, $description, $back_url) {
    // {CHECKOUT_SESSION_ID} musí zůstat doslova (Stripe ho sám nahradí) – proto se připojuje až za add_query_arg.
    $success = add_query_arg(['action' => 'mvgreen_stripe_return', 'mvg_back' => rawurlencode($back_url)], admin_url('admin-post.php'))
        . '&sid={CHECKOUT_SESSION_ID}';
    $cancel = add_query_arg('mvg_platba', 'zruseno', $back_url);
    $params = [
        'mode' => 'payment',
        'locale' => 'cs',
        'line_items' => [[
            'quantity' => 1,
            'price_data' => [
                'currency' => 'czk',
                'unit_amount' => (int) round($amount_kc * 100),
                'product_data' => ['name' => $description],
            ],
        ]],
        'client_reference_id' => $order_number,
        'metadata' => ['mvg_post' => (string) $post_id, 'mvg_order' => $order_number],
        'payment_intent_data' => ['description' => $order_number . ' – ' . $description],
        'success_url' => $success,
        'cancel_url' => $cancel,
        'expires_at' => time() + 2 * HOUR_IN_SECONDS,
    ];
    if ($email) $params['customer_email'] = $email;
    $json = mvgreen_stripe_request('POST', 'checkout/sessions', $params);
    if (is_wp_error($json)) return $json;
    if (empty($json['id']) || empty($json['url'])) return new WP_Error('stripe_create', 'Platbu se nepodařilo vytvořit.');
    return ['id' => (string) $json['id'], 'url' => (string) $json['url']];
}

/**
 * Autoritativně ověří Checkout Session u Stripe a případně aktivuje kód (idempotentně).
 * Vrací příspěvek objednávky, nebo null. Nevěří prohlížeči ani webhooku – jen odpovědi Stripe API.
 */
function mvgreen_stripe_sync($session_id) {
    if (!preg_match('~^cs_(test|live)_[A-Za-z0-9]+$~', $session_id)) return null;
    $posts = get_posts(['post_type' => 'mvgreen_kod', 'meta_key' => '_mvg_stripe_id', 'meta_value' => $session_id, 'numberposts' => 1, 'post_status' => 'any']);
    if (!$posts) return null;
    $post = $posts[0];
    if (get_post_meta($post->ID, '_mvg_status', true) === 'paid') return $post;
    $s = mvgreen_stripe_request('GET', 'checkout/sessions/' . rawurlencode($session_id));
    if (is_wp_error($s)) return $post;
    $expected_amount = (int) round(((float) get_post_meta($post->ID, '_mvg_amount', true)) * 100);
    $expected_order = (string) get_post_meta($post->ID, '_mvg_order_number', true);
    $ok = isset($s['payment_status'], $s['amount_total'], $s['currency'], $s['client_reference_id'])
        && $s['payment_status'] === 'paid'
        && (int) $s['amount_total'] === $expected_amount
        && strtolower($s['currency']) === 'czk'
        && (string) $s['client_reference_id'] === $expected_order;
    if ($ok) {
        mvgreen_activate_code($post->ID);
    } elseif (isset($s['status']) && $s['status'] === 'expired') {
        update_post_meta($post->ID, '_mvg_status', 'canceled');
    }
    return $post;
}

add_action('admin_post_nopriv_mvgreen_stripe_return', 'mvgreen_stripe_return_handle');
add_action('admin_post_mvgreen_stripe_return', 'mvgreen_stripe_return_handle');

function mvgreen_stripe_return_handle() {
    $back = isset($_GET['mvg_back']) ? rawurldecode(wp_unslash($_GET['mvg_back'])) : '';
    $back = wp_validate_redirect($back, home_url('/'));
    $sid = isset($_GET['sid']) ? sanitize_text_field(wp_unslash($_GET['sid'])) : '';
    $post = $sid ? mvgreen_stripe_sync($sid) : null;
    wp_safe_redirect(mvgreen_pay_return_url($post, $back));
    mvgreen_finish_response(); // zákazník nečeká na e-mail
    exit;
}

/**
 * Webhook Stripe – pojistka, když zákazník po zaplacení zavře prohlížeč dřív, než se vrátí na web.
 * Podpis se ověřuje tajemstvím webhooku; stav se pak stejně ověří dotazem na API (mvgreen_stripe_sync).
 * Adresa pro Stripe: /wp-admin/admin-post.php?action=mvgreen_stripe_webhook
 */
add_action('admin_post_nopriv_mvgreen_stripe_webhook', 'mvgreen_stripe_webhook_handle');
add_action('admin_post_mvgreen_stripe_webhook', 'mvgreen_stripe_webhook_handle');

function mvgreen_stripe_verify_signature($payload, $header, $secret, $tolerance = 300) {
    if (!$secret || !$header) return false;
    $t = 0; $sigs = [];
    foreach (explode(',', $header) as $part) {
        $kv = explode('=', trim($part), 2);
        if (count($kv) !== 2) continue;
        if ($kv[0] === 't') $t = (int) $kv[1];
        if ($kv[0] === 'v1') $sigs[] = $kv[1];
    }
    if (!$t || !$sigs || abs(time() - $t) > $tolerance) return false;
    $expected = hash_hmac('sha256', $t . '.' . $payload, $secret);
    foreach ($sigs as $sig) if (hash_equals($expected, $sig)) return true;
    return false;
}

function mvgreen_stripe_webhook_handle() {
    $payload = (string) file_get_contents('php://input');
    $header = isset($_SERVER['HTTP_STRIPE_SIGNATURE']) ? (string) wp_unslash($_SERVER['HTTP_STRIPE_SIGNATURE']) : '';
    if (!mvgreen_stripe_verify_signature($payload, $header, mvgreen_stripe_webhook_secret())) { status_header(400); exit; }
    $event = json_decode($payload, true);
    $type = isset($event['type']) ? $event['type'] : '';
    if (in_array($type, ['checkout.session.completed', 'checkout.session.async_payment_succeeded', 'checkout.session.expired'], true)
        && !empty($event['data']['object']['id'])) {
        mvgreen_stripe_sync((string) $event['data']['object']['id']);
    }
    status_header(200);
    mvgreen_finish_response(); // Stripe nečeká na e-mail (dřív 6–8 s, hrozilo opakování oznámení)
    exit;
}

/** Vytvoří platbu u aktivní brány a uloží její ID k objednávce. Vrací URL platební stránky nebo WP_Error. */
function mvgreen_pay_create($post_id, $package, $order_number, $email, $back) {
    if (mvgreen_pay_provider() === 'stripe') {
        $s = mvgreen_stripe_create_session($post_id, (int) $package['price'], $order_number, $email, $package['label'], $back);
        if (is_wp_error($s)) return $s;
        update_post_meta($post_id, '_mvg_stripe_id', $s['id']);
        update_post_meta($post_id, '_mvg_provider', 'stripe');
        return $s['url'];
    }
    $payment = mvgreen_gopay_create_payment((int) $package['price'], $order_number, $email, $package['label'], $back);
    if (is_wp_error($payment)) return $payment;
    update_post_meta($post_id, '_mvg_gopay_id', $payment['id']);
    update_post_meta($post_id, '_mvg_provider', 'gopay');
    return $payment['gw_url'];
}

/** Kam poslat zákazníka po návratu z brány (společné pro GoPay i Stripe). */
function mvgreen_pay_return_url($post, $back) {
    $status = 'cekame';
    $hash = '#mvg-koupit';
    if ($post) {
        $paid = get_post_meta($post->ID, '_mvg_status', true) === 'paid';
        if ($paid) $status = 'diky';
        // Roční plán: po zaplacení se stránka sama odemkne – kód jde v #části adresy (ta se neposílá na server
        // ani dál jako referer). 2026-11-17: zákazník po platbě nesmí opisovat kód ani znovu vyplňovat dotazník.
        if (mvgreen_code_has_grant_post($post->ID, 'care')) {
            $hash = $paid ? '#kod=' . rawurlencode($post->post_title) : '#mvg-plan';
        }
    }
    return add_query_arg('mvg_platba', $status, $back) . $hash;
}

/* ---------------------------------------------------------------------- *
 * Nákup: formulář (vykresluje assets/app.js) → admin-post handler → GoPay
 * ---------------------------------------------------------------------- */

add_action('admin_post_nopriv_mvgreen_buy', 'mvgreen_buy_handle');
add_action('admin_post_mvgreen_buy', 'mvgreen_buy_handle');

function mvgreen_buy_handle() {
    $back = isset($_POST['mvg_back']) ? esc_url_raw(wp_unslash($_POST['mvg_back'])) : home_url('/');
    $back = wp_validate_redirect($back, home_url('/'));

    if (!isset($_POST['mvg_nonce']) || !wp_verify_nonce(sanitize_text_field(wp_unslash($_POST['mvg_nonce'])), 'mvgreen_ai_test')) {
        mvgreen_buy_redirect($back, 'chyba-bezpecnost');
    }
    // Honeypot + minimální doba vyplnění.
    $started = isset($_POST['mvg_t']) ? (int) $_POST['mvg_t'] : 0;
    if (!empty($_POST['mvg_web']) || ($started && time() - $started < 2)) mvgreen_buy_redirect($back, 'chyba-udaje');

    $ip = isset($_SERVER['REMOTE_ADDR']) ? sanitize_text_field(wp_unslash($_SERVER['REMOTE_ADDR'])) : 'x';
    $ip_key = 'mvgreen_buy_' . md5($ip);
    $count = (int) get_transient($ip_key);
    if ($count >= 8) mvgreen_buy_redirect($back, 'chyba-limit');
    set_transient($ip_key, $count + 1, HOUR_IN_SECONDS);

    $email = sanitize_email(wp_unslash($_POST['mvg_email'] ?? ''));
    if (!$email || !is_email($email)) mvgreen_buy_redirect($back, 'chyba-email');
    if (empty($_POST['mvg_consent'])) mvgreen_buy_redirect($back, 'chyba-udaje');

    $package_id = isset($_POST['mvg_package']) ? sanitize_key(wp_unslash($_POST['mvg_package'])) : 'design';
    $package = mvgreen_package($package_id);
    if (!$package) mvgreen_buy_redirect($back, 'chyba-udaje');

    if (!mvgreen_pay_provider()) mvgreen_buy_redirect($back, 'chyba-platba-nenastavena');

    $code = mvgreen_generate_unique_code();
    $post_id = wp_insert_post([
        'post_type' => 'mvgreen_kod',
        'post_status' => 'publish',
        'post_title' => $code,
    ], true);
    if (is_wp_error($post_id) || !$post_id) mvgreen_buy_redirect($back, 'chyba-platba');

    $order_number = 'MVG-' . $post_id . '-' . wp_generate_password(4, false, false);
    update_post_meta($post_id, '_mvg_email', $email);
    update_post_meta($post_id, '_mvg_uses_total', (int) $package['uses']);
    update_post_meta($post_id, '_mvg_uses_left', 0);
    update_post_meta($post_id, '_mvg_amount', (int) $package['price']);
    update_post_meta($post_id, '_mvg_status', 'pending');
    update_post_meta($post_id, '_mvg_order_number', $order_number);
    mvgreen_store_consent($post_id);
    mvgreen_store_grants($post_id, $package);
    update_post_meta($post_id, '_mvg_back', $back);

    $pay_url = mvgreen_pay_create($post_id, $package, $order_number, $email, $back);
    if (is_wp_error($pay_url)) {
        update_post_meta($post_id, '_mvg_status', 'canceled');
        mvgreen_buy_redirect($back, 'chyba-platba');
    }

    wp_redirect($pay_url);
    exit;
}

function mvgreen_buy_redirect($back, $status) {
    wp_safe_redirect(add_query_arg('mvg_platba', $status, $back) . '#mvg-koupit');
    exit;
}

/** Návrat z GoPay: jen orientační zpráva. Kód posílá výhradně ověřená notifikace níže. */
add_action('admin_post_nopriv_mvgreen_gopay_return', 'mvgreen_gopay_return_handle');
add_action('admin_post_mvgreen_gopay_return', 'mvgreen_gopay_return_handle');

function mvgreen_gopay_return_handle() {
    // Referer v tuto chvíli ukazuje na GoPay, ne na náš web – cílovou adresu jsme si
    // proto poslali GoPay předem v return_url (viz mvgreen_gopay_create_payment).
    $back = isset($_GET['mvg_back']) ? rawurldecode(wp_unslash($_GET['mvg_back'])) : '';
    $back = wp_validate_redirect($back, home_url('/'));
    $gopay_id = isset($_GET['id']) ? sanitize_text_field(wp_unslash($_GET['id'])) : '';
    $post = null;
    if ($gopay_id && preg_match('~^\d+$~', $gopay_id)) {
        $posts = get_posts(['post_type' => 'mvgreen_kod', 'meta_key' => '_mvg_gopay_id', 'meta_value' => $gopay_id, 'numberposts' => 1, 'post_status' => 'any']);
        if ($posts) $post = $posts[0];
    }
    wp_safe_redirect(mvgreen_pay_return_url($post, $back));
    exit;
}

/**
 * Notifikace GoPay: nezabezpečené GET s pouze "id" – podle dokumentace GoPay bez podpisu.
 * Bere se jen jako signál "zkontroluj stav"; teprve autentizovaný dotaz na stav rozhoduje,
 * a částka i číslo objednávky se porovnají s tím, co máme uložené u sebe.
 */
add_action('admin_post_nopriv_mvgreen_gopay_notify', 'mvgreen_gopay_notify_handle');
add_action('admin_post_mvgreen_gopay_notify', 'mvgreen_gopay_notify_handle');

function mvgreen_gopay_notify_handle() {
    $gopay_id = isset($_GET['id']) ? sanitize_text_field(wp_unslash($_GET['id'])) : '';
    if (!$gopay_id || !preg_match('~^\d+$~', $gopay_id)) { status_header(400); exit; }

    $posts = get_posts(['post_type' => 'mvgreen_kod', 'meta_key' => '_mvg_gopay_id', 'meta_value' => $gopay_id, 'numberposts' => 1, 'post_status' => 'any']);
    if (!$posts) { status_header(200); exit; } // neznámá platba pro nás – nic nedělat, ale potvrdit příjem

    $post = $posts[0];
    if (get_post_meta($post->ID, '_mvg_status', true) === 'paid') { status_header(200); exit; } // idempotentní

    $data = mvgreen_gopay_payment_status($gopay_id);
    if (is_wp_error($data)) { status_header(502); exit; }

    $expected_amount = (int) round(((float) get_post_meta($post->ID, '_mvg_amount', true)) * 100);
    $expected_order = (string) get_post_meta($post->ID, '_mvg_order_number', true);
    $amount_ok = isset($data['amount']) && (int) $data['amount'] === $expected_amount;
    $order_ok = isset($data['order_number']) && (string) $data['order_number'] === $expected_order;

    if ($data['state'] === 'PAID' && $amount_ok && $order_ok) {
        mvgreen_activate_code($post->ID);
    } elseif (in_array($data['state'], ['CANCELED', 'TIMEOUTED'], true)) {
        update_post_meta($post->ID, '_mvg_status', 'canceled');
    }
    status_header(200);
    exit;
}

/** Aktivuje kód (uvolní použití) a pošle ho e-mailem. Volá se jen po ověřeném stavu PAID. */
// 2026-12-02 (GDPR a podmínky): důkaz souhlasu se zahájením plnění a ztrátou práva na odstoupení – čas, verze podmínek a otisk IP (ne samotná IP).
define('MVGREEN_VOP_REV', '2026-12-02');
function mvgreen_store_consent($post_id) {
    $ip = isset($_SERVER['REMOTE_ADDR']) ? sanitize_text_field(wp_unslash($_SERVER['REMOTE_ADDR'])) : '';
    update_post_meta($post_id, '_mvg_consent', wp_json_encode([
        't' => time(), 'vop' => MVGREEN_VOP_REV, 'ip' => $ip ? hash('sha256', $ip . wp_salt('auth')) : '',
    ]));
}

// 2026-12-02: nezaplacené a zrušené objednávky (e-mail zákazníka) se po 30 dnech mažou; zaplacené zůstávají (viz zásady ochrany osobních údajů).
add_action('init', function () {
    if (!wp_next_scheduled('mvgreen_cleanup_unpaid')) wp_schedule_event(time() + HOUR_IN_SECONDS, 'daily', 'mvgreen_cleanup_unpaid');
});
add_action('mvgreen_cleanup_unpaid', function () {
    $q = new WP_Query([
        'post_type' => 'mvgreen_kod', 'post_status' => 'any', 'posts_per_page' => 50, 'fields' => 'ids', 'no_found_rows' => true,
        'date_query' => [['before' => '30 days ago']],
        'meta_query' => [['key' => '_mvg_status', 'value' => ['pending', 'canceled'], 'compare' => 'IN']],
    ]);
    foreach ($q->posts as $id) {
        if (get_post_meta($id, '_mvg_status', true) === 'paid') continue;
        wp_delete_post($id, true);
    }
});

/** Odešle e-mail až po odeslání odpovědi prohlížeči/Stripe (shutdown) – SMTP trvá několik sekund (2026-11-20: odpověď webhooku trvala 6–8 s). */
function mvgreen_mail_later($to, $subject, $body) {
    add_action('shutdown', function () use ($to, $subject, $body) { wp_mail($to, $subject, $body); });
}

/** Ukončí odpověď (prázdné tělo) a nechá PHP dobíhat na pozadí; následný kód a shutdown už nikoho nezdržují. */
function mvgreen_finish_response() {
    ignore_user_abort(true);
    if (!headers_sent()) { header('Content-Length: 0'); header('Connection: close'); }
    if (function_exists('fastcgi_finish_request')) { fastcgi_finish_request(); return; }
    while (ob_get_level() > 0) { @ob_end_flush(); }
    flush();
}

function mvgreen_activate_code($post_id) {
    // Návrat zákazníka a webhook Stripe běží současně – bez atomického zámku by e-mail s kódem odešel dvakrát.
    if (!add_post_meta($post_id, '_mvg_activated', time(), true)) return;
    $uses = (int) get_post_meta($post_id, '_mvg_uses_total', true);
    update_post_meta($post_id, '_mvg_status', 'paid');
    update_post_meta($post_id, '_mvg_uses_left', $uses);
    $email = get_post_meta($post_id, '_mvg_email', true);
    $code = get_post_field('post_title', $post_id);
    if ($email && is_email($email) && $code && mvgreen_code_has_grant_post($post_id, 'care') && !mvgreen_code_has_grant_post($post_id, 'design')) {
        // 2026-11-17: kupující plánu trávníku dostával e-mail o „AI návrhu zahrady“.
        $back = get_post_meta($post_id, '_mvg_back', true);
        $link = $back ? strtok($back, '#') . '#kod=' . rawurlencode($code) : '';
        $terms = home_url('/obchodni-podminky/');
        $body = "Dobrý den,

děkujeme za platbu. Váš roční plán péče o trávník je odemčený.

Kód k plánu:

    " . $code . "

"
            . ($link ? "Plán otevřete tímto odkazem (odemkne se sám):
" . $link . "

" : '')
            . "Na jiném zařízení zadejte kód na stránce plánu do pole „Už máte kód z e-mailu?“ a vyplňte znovu údaje o trávníku.
"
            . "Kód si uschovejte. Přístup k plánu platí, dokud plán na webu provozujeme. Kód nikomu nepředávejte.

Připomínky do kalendáře si uložíte tlačítkem v plánu.

Objednávka: " . get_post_meta($post_id, '_mvg_order_number', true) . ", roční plán péče o trávník, " . (int) get_post_meta($post_id, '_mvg_amount', true) . " Kč (prodávající není plátcem DPH), " . wp_date('j. n. Y') . ".

Potvrzení souhlasu: před zaplacením jste výslovně souhlasili se zahájením plnění ihned po zaplacení a vzali na vědomí, že tím ztrácíte právo na odstoupení od smlouvy do 14 dnů (§ 1837 písm. l občanského zákoníku). Obchodní podmínky: " . $terms . "
Reklamace a dotazy: " . MVGREEN_EMAIL . "

Martin Vondrovic
MV GREEN, Pelechy 46, 344 01 Domažlice, IČO 21119121";
        mvgreen_mail_later($email, 'MV GREEN – váš roční plán péče o trávník', $body);
    } elseif ($email && is_email($email) && $code) {
        $subject = 'MV GREEN – váš kód pro AI návrh zahrady';
        $body = "Dobrý den,\n\ndíky za platbu. Váš kód pro AI návrh zahrady je:\n\n    " . $code . "\n\n"
            . "Zadejte ho v návrháři zahrady v kroku generování návrhu. Kód platí pro " . $uses . " vygenerování.\n\nMV GREEN";
        mvgreen_mail_later($email, $subject, $body);
    }
}

/**
 * Trvale uloží hotový AI návrh k zákazníkovu kódu a pošle e-mail s odkazem zpět na výsledek –
 * pojistka proti tomu, že zákazník o návrh přijde při pádu stránky/prohlížeče. Ukládá se mimo
 * mvgreen-ai-log (ten se rotuje a po 60 souborech maže), do vlastní nerotované složky, takže
 * výsledek zůstává dostupný natrvalo. Chyba uložení nebo e-mailu požadavek nezastaví – živý
 * výsledek dostane zákazník v prohlížeči tak jako tak, tohle je jen záložní kanál.
 */
function mvgreen_save_result_and_notify($post_id, $b64_image) {
    $bytes = base64_decode((string) $b64_image, true);
    if (!$bytes) return;
    $up = wp_upload_dir();
    $dir = trailingslashit($up['basedir']) . 'mvgreen-ai-vysledky';
    if (!wp_mkdir_p($dir)) return;
    if (function_exists('mvgreen_harden_upload_dir')) mvgreen_harden_upload_dir($dir);
    // Filename built only from the (already-integer) post ID and a random server-side suffix –
    // never from user input – so there is no path-traversal or overwrite surface here.
    $filename = 'navrh-' . (int) $post_id . '-' . wp_generate_password(12, false, false) . '.png';
    if (@file_put_contents($dir . '/' . $filename, $bytes) === false) return;
    update_post_meta($post_id, '_mvg_result_url', trailingslashit($up['baseurl']) . 'mvgreen-ai-vysledky/' . $filename);
    update_post_meta($post_id, '_mvg_result_at', time());

    $email = get_post_meta($post_id, '_mvg_email', true);
    $code = get_post_field('post_title', $post_id);
    if (!$email || !is_email($email) || !$code) return;
    // Same-origin page the request came from (the designer page itself) – same reasoning as the
    // existing AJAX purchase flow above, which already treats the referer as reliable here.
    $page = wp_get_referer() ?: home_url('/');
    $page = strtok($page, '#'); // drop any fragment before appending the query arg
    $link = add_query_arg('mvg', rawurlencode($code), $page);
    $subject = 'MV GREEN – váš návrh zahrady je hotový';
    $body = "Dobrý den,\n\nváš AI návrh zahrady je hotový a uložený, ať o něj nepřijdete.\n\n"
        . "Otevřete si ho zde:\n" . $link . "\n\n"
        . "Pokud by se odkaz neotevřel, stačí na stránce s návrhářem zahrady zadat svůj kód " . $code . ".\n\nMV GREEN";
    wp_mail($email, $subject, $body);
}

/* ---------------------------------------------------------------------- *
 * Veřejné AJAX endpointy pro návrhář (assets/app.js)
 * ---------------------------------------------------------------------- */

/** Jen ověří platnost kódu, nic nečerpá – pro okamžitou zpětnou vazbu ve formuláři. */
add_action('wp_ajax_nopriv_mvgreen_kod_check', 'mvgreen_kod_check_handle');
add_action('wp_ajax_mvgreen_kod_check', 'mvgreen_kod_check_handle');

function mvgreen_kod_check_handle() {
    check_ajax_referer('mvgreen_ai_test', 'nonce');
    if (mvgreen_code_rate_limited()) wp_send_json_error(['message' => 'Příliš mnoho pokusů. Zkuste to prosím za chvíli.']);
    $code = isset($_POST['code']) ? sanitize_text_field(wp_unslash($_POST['code'])) : '';
    $post = mvgreen_find_code_post($code);
    if (!$post) wp_send_json_error(['message' => 'Neplatný kód.']);
    $status = get_post_meta($post->ID, '_mvg_status', true);
    if ($status !== 'paid') wp_send_json_error(['message' => $status === 'pending' ? 'Platba se ještě zpracovává. Zkuste to prosím za chvíli.' : 'Tento kód není platný.']);
    $grants = mvgreen_code_grants($post);
    $left = (int) get_post_meta($post->ID, '_mvg_uses_left', true);
    // "Vyčerpaný" platí jen pro AI návrh (uses_left se čerpá jen při jeho generování) - kód jen
    // s grantem 'care' žádné 'uses' nepotřebuje, plán péče se nečerpá, jen se odemyká.
    if (in_array('design', $grants, true) && $left <= 0 && !in_array('care', $grants, true)) {
        wp_send_json_error(['message' => 'Tento kód je už vyčerpaný.']);
    }
    $res = ['left' => $left, 'grants' => $grants];
    if (in_array('care', $grants, true)) {
        $f = json_decode((string) get_post_meta($post->ID, '_mvg_form', true), true);
        if (is_array($f)) $res['form'] = $f; // odpovědi zákazníka – plán se sestaví i na jiném zařízení
    }
    wp_send_json_success($res);
}

/**
 * Vrátí už jednou vygenerovaný návrh podle kódu – čistě pro čtení, žádné použití kódu se tím
 * nečerpá (na rozdíl od mvgreen_redeem_code_use). Pojistka pro zákazníka: i po pádu stránky
 * nebo prohlížeče, nebo z odkazu v e-mailu, se dá návrh znovu zobrazit.
 */
add_action('wp_ajax_nopriv_mvgreen_ai_result', 'mvgreen_ai_result_handle');
add_action('wp_ajax_mvgreen_ai_result', 'mvgreen_ai_result_handle');

function mvgreen_ai_result_handle() {
    check_ajax_referer('mvgreen_ai_test', 'nonce');
    if (mvgreen_code_rate_limited()) wp_send_json_error(['message' => 'Příliš mnoho pokusů. Zkuste to prosím za chvíli.']);
    $code = isset($_POST['code']) ? sanitize_text_field(wp_unslash($_POST['code'])) : '';
    $post = mvgreen_find_code_post($code);
    // Same generic message as mvgreen_kod_check_handle for any invalid/unpaid code – this adds no
    // new way to tell a real code from a fake one beyond what that endpoint already reveals.
    if (!$post || get_post_meta($post->ID, '_mvg_status', true) !== 'paid') {
        wp_send_json_error(['message' => 'Neplatný nebo nezaplacený kód.']);
    }
    $url = get_post_meta($post->ID, '_mvg_result_url', true);
    if (!$url) wp_send_json_error(['message' => 'Návrh pro tento kód ještě není hotový.']);
    wp_send_json_success(['image' => $url, 'at' => (int) get_post_meta($post->ID, '_mvg_result_at', true)]);
}

/** Vytvoří platbu přímo z návrháře (AJAX), aby nebylo nutné opouštět stránku před přesměrováním na GoPay. */
add_action('wp_ajax_nopriv_mvgreen_kod_buy', 'mvgreen_kod_buy_handle');
add_action('wp_ajax_mvgreen_kod_buy', 'mvgreen_kod_buy_handle');

/** Odpovědi z dotazníku plánu uložené k objednávce (2026-11-20) – aby se plán otevřel z e-mailu na jakémkoli zařízení.
 * Propustí se jen povolené tvary a délky, do databáze se nedostane nic cizího. */
function mvgreen_sanitize_plan_form($raw) {
    $d = json_decode((string) $raw, true);
    if (!is_array($d) || !isset($d['f']) || !is_array($d['f'])) return '';
    $clean = function ($arr, $max) {
        $out = [];
        foreach ($arr as $k => $v) {
            if (count($out) >= $max) break;
            if (!is_string($k) || !preg_match('/^[A-Za-z0-9:_-]{1,40}$/', $k)) continue;
            if (is_bool($v)) $out[$k] = $v;
            elseif (is_int($v) || is_float($v)) $out[$k] = $v + 0;
            elseif (is_string($v)) $out[$k] = mb_substr(sanitize_text_field($v), 0, 80);
        }
        return $out;
    };
    $out = ['f' => $clean($d['f'], 60)];
    if (isset($d['c']) && is_array($d['c'])) $out['c'] = $clean($d['c'], 30);
    $json = wp_json_encode($out);
    return ($json && strlen($json) <= 4000) ? $json : '';
}

function mvgreen_kod_buy_handle() {
    check_ajax_referer('mvgreen_ai_test', 'nonce');
    $ip = isset($_SERVER['REMOTE_ADDR']) ? sanitize_text_field(wp_unslash($_SERVER['REMOTE_ADDR'])) : 'x';
    $ip_key = 'mvgreen_buy_' . md5($ip);
    $count = (int) get_transient($ip_key);
    if ($count >= 8) wp_send_json_error(['message' => 'Odeslali jste několik požadavků za sebou. Zkuste to prosím za chvíli.']);
    set_transient($ip_key, $count + 1, HOUR_IN_SECONDS);

    $email = sanitize_email(wp_unslash($_POST['email'] ?? ''));
    if (!$email || !is_email($email)) wp_send_json_error(['message' => 'Zadejte prosím platný e-mail.']);
    if (empty($_POST['consent'])) wp_send_json_error(['message' => 'Potvrďte prosím souhlas se zahájením plnění před odesláním platby.']);
    if (!mvgreen_pay_provider()) wp_send_json_error(['message' => 'Platby zatím nejsou spuštěné. Zkuste to prosím později.']);

    $package_id = isset($_POST['package']) ? sanitize_key(wp_unslash($_POST['package'])) : 'design';
    $package = mvgreen_package($package_id);
    if (!$package) wp_send_json_error(['message' => 'Neplatný balíček.']);
    $code = mvgreen_generate_unique_code();
    $post_id = wp_insert_post(['post_type' => 'mvgreen_kod', 'post_status' => 'publish', 'post_title' => $code], true);
    if (is_wp_error($post_id) || !$post_id) wp_send_json_error(['message' => 'Platbu se nepodařilo připravit.']);

    $order_number = 'MVG-' . $post_id . '-' . wp_generate_password(4, false, false);
    update_post_meta($post_id, '_mvg_email', $email);
    update_post_meta($post_id, '_mvg_uses_total', (int) $package['uses']);
    update_post_meta($post_id, '_mvg_uses_left', 0);
    update_post_meta($post_id, '_mvg_amount', (int) $package['price']);
    update_post_meta($post_id, '_mvg_status', 'pending');
    update_post_meta($post_id, '_mvg_order_number', $order_number);
    mvgreen_store_consent($post_id);
    mvgreen_store_grants($post_id, $package);
    if (in_array('care', $package['grants'], true) && !empty($_POST['form'])) {
        $form_json = mvgreen_sanitize_plan_form(wp_unslash($_POST['form']));
        if ($form_json !== '') update_post_meta($post_id, '_mvg_form', $form_json);
    }

    $back = wp_get_referer() ?: home_url('/'); // same-origin AJAX request – referer is reliable here
    update_post_meta($post_id, '_mvg_back', $back);
    $pay_url = mvgreen_pay_create($post_id, $package, $order_number, $email, $back);
    if (is_wp_error($pay_url)) {
        update_post_meta($post_id, '_mvg_status', 'canceled');
        wp_send_json_error(['message' => 'Platbu se nepodařilo vytvořit. Zkuste to prosím znovu.']);
    }
    wp_send_json_success(['redirect' => $pay_url]);
}

/**
 * Admin-only: simulace úspěšné platby bez skutečné brány. Funguje jen v testovacím režimu brány
 * (GoPay sandbox / Stripe sk_test_) nebo dokud platba není nastavená – s ostrými klíči se sám vypne.
 */
add_action('wp_ajax_mvgreen_kod_simulate', function () {
    if (!current_user_can('manage_options')) wp_send_json_error(['message' => 'Pouze správce webu.'], 403);
    check_ajax_referer('mvgreen_ai_test', 'nonce');
    if (!mvgreen_pay_test_mode()) {
        wp_send_json_error(['message' => 'Simulace je dostupná jen v testovacím (sandbox) režimu.'], 403);
    }
    $email = sanitize_email(wp_unslash($_POST['email'] ?? 'test@example.com')) ?: 'test@example.com';
    $package_id = isset($_POST['package']) ? sanitize_key(wp_unslash($_POST['package'])) : 'design';
    $package = mvgreen_package($package_id) ?: mvgreen_package('design');
    $code = mvgreen_generate_unique_code();
    $post_id = wp_insert_post(['post_type' => 'mvgreen_kod', 'post_status' => 'publish', 'post_title' => $code], true);
    if (is_wp_error($post_id) || !$post_id) wp_send_json_error(['message' => 'Simulaci se nepodařilo vytvořit.']);
    update_post_meta($post_id, '_mvg_email', $email);
    update_post_meta($post_id, '_mvg_uses_total', (int) $package['uses']);
    update_post_meta($post_id, '_mvg_amount', (int) $package['price']);
    update_post_meta($post_id, '_mvg_order_number', 'SIM-' . $post_id);
    update_post_meta($post_id, '_mvg_gopay_id', 'sim-' . $post_id);
    mvgreen_store_grants($post_id, $package);
    mvgreen_activate_code($post_id);
    wp_send_json_success(['code' => $code, 'left' => (int) get_post_meta($post_id, '_mvg_uses_left', true)]);
});

/* ---------------------------------------------------------------------- *
 * Administrace: přehledové sloupce
 * ---------------------------------------------------------------------- */

add_filter('manage_mvgreen_kod_posts_columns', function ($cols) {
    $new = ['cb' => $cols['cb'], 'title' => 'Kód'];
    $new['mvg_status'] = 'Stav';
    $new['mvg_email'] = 'E-mail';
    $new['mvg_left'] = 'Zbývá';
    $new['mvg_consent'] = 'Souhlas (čas, podmínky)';
    $new['date'] = $cols['date'];
    return $new;
});
add_action('manage_mvgreen_kod_posts_custom_column', function ($col, $id) {
    if ($col === 'mvg_status') {
        $map = ['pending' => 'čeká na platbu', 'paid' => 'zaplaceno', 'canceled' => 'zrušeno'];
        $status = get_post_meta($id, '_mvg_status', true);
        echo esc_html($map[$status] ?? $status);
    }
    if ($col === 'mvg_email') echo esc_html(get_post_meta($id, '_mvg_email', true));
    if ($col === 'mvg_left') echo esc_html(get_post_meta($id, '_mvg_uses_left', true) . ' / ' . get_post_meta($id, '_mvg_uses_total', true));
    // 2026-12-02: důkaz souhlasu se zahájením plnění (čas a verze podmínek; IP jen jako otisk, v přehledu se neukazuje)
    if ($col === 'mvg_consent') {
        $c = json_decode((string) get_post_meta($id, '_mvg_consent', true), true);
        echo $c && !empty($c['t']) ? esc_html(wp_date('j. n. Y H:i', (int) $c['t']) . ' · ' . ($c['vop'] ?? '')) : '–';
    }
}, 10, 2);
