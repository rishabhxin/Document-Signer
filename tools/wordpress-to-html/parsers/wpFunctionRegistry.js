(function (root) {
  'use strict';

  const NS = (root.OpenSignWpToHtml = root.OpenSignWpToHtml || {});

  // Classification Categories:
  // 'static_value' | 'template_render' | 'database_dependent' |
  // 'asset_related' | 'dynamic_functionality' | 'backend_only' | 'unsupported'
  const REGISTRY = {
    // A. Site Information (static_value)
    bloginfo: { category: 'static_value', desc: 'Site metadata output' },
    get_bloginfo: { category: 'static_value', desc: 'Site metadata lookup' },
    home_url: { category: 'static_value', desc: 'Site homepage URL' },
    site_url: { category: 'static_value', desc: 'WordPress site URL' },
    get_template_directory_uri: { category: 'static_value', desc: 'Theme asset base URL' },
    get_stylesheet_directory_uri: { category: 'static_value', desc: 'Active stylesheet base URL' },
    get_theme_file_uri: { category: 'static_value', desc: 'Theme file URL' },
    language_attributes: { category: 'static_value', desc: 'HTML lang attribute' },
    body_class: { category: 'static_value', desc: 'Body CSS classes' },
    post_class: { category: 'static_value', desc: 'Post wrapper CSS classes' },
    wp_title: { category: 'static_value', desc: 'Document title' },
    wp_get_document_title: { category: 'static_value', desc: 'Document title' },
    esc_html: { category: 'static_value', desc: 'HTML escaping helper' },
    esc_attr: { category: 'static_value', desc: 'Attribute escaping helper' },
    esc_url: { category: 'static_value', desc: 'URL escaping helper' },
    esc_html__: { category: 'static_value', desc: 'Translated static string' },
    esc_html_e: { category: 'static_value', desc: 'Echo translated string' },
    esc_attr__: { category: 'static_value', desc: 'Translated attribute string' },
    esc_attr_e: { category: 'static_value', desc: 'Echo translated attribute' },
    __: { category: 'static_value', desc: 'i18n string helper' },
    _e: { category: 'static_value', desc: 'Echo i18n string' },

    // B. Content Functions (database_dependent)
    the_title: { category: 'database_dependent', desc: 'Post/page title' },
    get_the_title: { category: 'database_dependent', desc: 'Post/page title lookup' },
    the_content: { category: 'database_dependent', desc: 'Post/page HTML content' },
    get_the_content: { category: 'database_dependent', desc: 'Post/page content lookup' },
    the_excerpt: { category: 'database_dependent', desc: 'Post excerpt' },
    get_the_excerpt: { category: 'database_dependent', desc: 'Post excerpt lookup' },
    the_permalink: { category: 'database_dependent', desc: 'Post/page permalink URL' },
    get_permalink: { category: 'database_dependent', desc: 'Permalink lookup' },
    the_post_thumbnail: { category: 'database_dependent', desc: 'Featured image' },
    get_the_post_thumbnail: { category: 'database_dependent', desc: 'Featured image HTML' },
    has_post_thumbnail: { category: 'database_dependent', desc: 'Featured image check' },
    the_date: { category: 'database_dependent', desc: 'Publication date' },
    get_the_date: { category: 'database_dependent', desc: 'Publication date lookup' },
    the_time: { category: 'database_dependent', desc: 'Publication time' },
    the_author: { category: 'database_dependent', desc: 'Post author name' },
    get_the_author: { category: 'database_dependent', desc: 'Post author lookup' },
    the_category: { category: 'database_dependent', desc: 'Post categories' },
    the_tags: { category: 'database_dependent', desc: 'Post tags' },
    have_posts: { category: 'database_dependent', desc: 'WordPress post loop check' },
    the_post: { category: 'database_dependent', desc: 'Advance WordPress post loop' },
    the_id: { category: 'database_dependent', desc: 'Current post ID' },
    get_the_id: { category: 'database_dependent', desc: 'Current post ID lookup' },

    // C. Template & Layout Rendering (template_render)
    get_header: { category: 'template_render', desc: 'Include header template' },
    get_footer: { category: 'template_render', desc: 'Include footer template' },
    get_sidebar: { category: 'template_render', desc: 'Include sidebar template' },
    get_template_part: { category: 'template_render', desc: 'Include reusable template part' },
    wp_head: { category: 'template_render', desc: 'Head stylesheet/meta injection' },
    wp_footer: { category: 'template_render', desc: 'Footer script injection' },
    wp_body_open: { category: 'template_render', desc: 'Body open hook' },
    wp_nav_menu: { category: 'template_render', desc: 'Navigation menu markup' },
    the_custom_logo: { category: 'template_render', desc: 'Site custom logo' },
    has_custom_logo: { category: 'template_render', desc: 'Custom logo check' },

    // D. Asset Registration (asset_related)
    wp_enqueue_style: { category: 'asset_related', desc: 'Enqueue frontend CSS stylesheet' },
    wp_register_style: { category: 'asset_related', desc: 'Register CSS stylesheet' },
    wp_enqueue_script: { category: 'asset_related', desc: 'Enqueue frontend JavaScript' },
    wp_register_script: { category: 'asset_related', desc: 'Register JavaScript file' },
    wp_localize_script: { category: 'asset_related', desc: 'Pass backend variables to JS' },
    wp_add_inline_style: { category: 'asset_related', desc: 'Attach inline CSS rules' },

    // E. Dynamic Functionality (dynamic_functionality)
    do_shortcode: { category: 'dynamic_functionality', desc: 'Dynamic shortcode execution' },
    get_search_form: { category: 'dynamic_functionality', desc: 'Server-side WordPress search form' },
    dynamic_sidebar: { category: 'dynamic_functionality', desc: 'Dynamic widget area' },
    comments_template: { category: 'dynamic_functionality', desc: 'Dynamic comments system' },
    comment_form: { category: 'dynamic_functionality', desc: 'Comment submission form' },
    the_posts_pagination: { category: 'dynamic_functionality', desc: 'Dynamic post pagination' },
    paginate_links: { category: 'dynamic_functionality', desc: 'Dynamic archive pagination' },
    wp_query: { category: 'dynamic_functionality', desc: 'Custom database WP_Query' },
    query_posts: { category: 'dynamic_functionality', desc: 'Custom database query' },
    get_posts: { category: 'dynamic_functionality', desc: 'Dynamic post query' },

    // F. Backend-Only WordPress Runtime (backend_only — NEVER rendered into HTML!)
    add_action: { category: 'backend_only', desc: 'WordPress action hook registration' },
    do_action: { category: 'backend_only', desc: 'WordPress action hook trigger' },
    add_filter: { category: 'backend_only', desc: 'WordPress filter registration' },
    apply_filters: { category: 'backend_only', desc: 'WordPress filter execution' },
    add_theme_support: { category: 'backend_only', desc: 'Theme capability declaration' },
    register_nav_menus: { category: 'backend_only', desc: 'Menu location registration' },
    register_sidebar: { category: 'backend_only', desc: 'Widget area registration' },
    register_post_type: { category: 'backend_only', desc: 'Custom post type registration' },
    register_taxonomy: { category: 'backend_only', desc: 'Custom taxonomy registration' },
    get_user_meta: { category: 'backend_only', desc: 'User metadata lookup (admin/backend)' },
    update_user_meta: { category: 'backend_only', desc: 'User metadata persistence' },
    get_current_user_id: { category: 'backend_only', desc: 'Authenticated user session lookup' },
    is_plugin_active: { category: 'backend_only', desc: 'Plugin dependency check (backend)' },
    get_plugins: { category: 'backend_only', desc: 'Installed plugins registry (admin)' },
    wp_get_theme: { category: 'backend_only', desc: 'Theme metadata object (backend)' },
    register_assets: { category: 'backend_only', desc: 'Internal theme asset registration method' },
    is_admin: { category: 'backend_only', desc: 'WP Admin context check' },
    is_user_logged_in: { category: 'backend_only', desc: 'Authentication session check' },
    current_user_can: { category: 'backend_only', desc: 'User capability check' },
    wp_nonce_field: { category: 'backend_only', desc: 'CSRF nonce generation' },
    check_ajax_referer: { category: 'backend_only', desc: 'AJAX security verification' },
    register_rest_route: { category: 'backend_only', desc: 'REST API route registration' },
    add_menu_page: { category: 'backend_only', desc: 'WP Admin menu registration' },
    add_submenu_page: { category: 'backend_only', desc: 'WP Admin submenu registration' },
    register_setting: { category: 'backend_only', desc: 'WP Admin settings registration' },
    load_theme_textdomain: { category: 'backend_only', desc: 'Translation domain loader' },
    get_option: { category: 'backend_only', desc: 'Database option lookup' },
    get_theme_mod: { category: 'backend_only', desc: 'Customizer setting lookup' },

    // G. Unsupported Server-Side Plugins / Commerce / Auth (unsupported)
    wp_login_form: { category: 'unsupported', desc: 'WordPress login authentication form' },
    wp_mail: { category: 'unsupported', desc: 'Server-side PHP email dispatch' },
    is_woocommerce: { category: 'unsupported', desc: 'WooCommerce dynamic e-commerce' },
    woocommerce_content: { category: 'unsupported', desc: 'WooCommerce shop/checkout runtime' },
    gravity_form: { category: 'unsupported', desc: 'Gravity Forms server-side form' },
    wpforms: { category: 'unsupported', desc: 'WPForms server-side form' },
    get_field: { category: 'unsupported', desc: 'ACF dynamic custom field lookup' },
    the_field: { category: 'unsupported', desc: 'ACF dynamic custom field output' },
  };

  function lookupFunction(fnName) {
    const low = String(fnName || '').replace(/^\\+/, '').toLowerCase();
    if (REGISTRY[low]) return { name: fnName, ...REGISTRY[low] };
    if (low.startsWith('woocommerce_') || low === 'wc') {
      return { name: fnName, category: 'unsupported', desc: 'WooCommerce e-commerce runtime' };
    }
    if (low.startsWith('wpcf7')) {
      return { name: fnName, category: 'unsupported', desc: 'Contact Form 7 plugin runtime' };
    }
    if (low.startsWith('elementor_')) {
      return { name: fnName, category: 'unsupported', desc: 'Elementor page builder runtime' };
    }
    if (low.startsWith('wp_ajax') || low.startsWith('admin_')) {
      return { name: fnName, category: 'backend_only', desc: 'WordPress admin/AJAX backend handler' };
    }
    return { name: fnName, category: 'unknown', desc: 'Custom or unrecognised PHP function' };
  }

  /**
   * Detect Gutenberg blocks and major page builders inside HTML/XML/SQL content.
   */
  function detectBlocksAndBuilders(text) {
    const s = String(text || '');
    const builders = new Set();
    const blocks = new Set();

    const gRe = /<!--\s*wp:([a-z0-9_-]+(?:\/[a-z0-9_-]+)?)/gi;
    let m;
    while ((m = gRe.exec(s)) !== null) blocks.add(m[1]);

    if (/elementor-section|elementor-widget|data-elementor-type/i.test(s)) builders.add('Elementor');
    if (/\[vc_row|\[vc_column|wpb_wrapper/i.test(s)) builders.add('WPBakery Page Builder');
    if (/\[et_pb_section|\[et_pb_row/i.test(s)) builders.add('Divi Builder');
    if (/fl-builder-content|fl-row-content/i.test(s)) builders.add('Beaver Builder');

    return {
      gutenbergBlocks: Array.from(blocks),
      pageBuilders: Array.from(builders),
    };
  }

  NS.WpFunctionRegistry = {
    REGISTRY,
    lookupFunction,
    detectBlocksAndBuilders,
  };
})(typeof window !== 'undefined' ? window : globalThis);
