(function (root) {
  'use strict';

  const NS = (root.OpenSignWpToHtml = root.OpenSignWpToHtml || {});

  const DEFAULT_SETTINGS = {
    projectName: 'regression-test',
    siteTitle: '',
    siteDescription: '',
    includeImages: true,
    includeCss: true,
    includeResponsiveCss: true,
    preserveSuppliedCss: true,
    includeJs: true,
    includeSuppliedJs: true,
    preserveSlugs: true,
    generateSitemap: true,
    generateRobots: true,
    generate404: true,
  };

  async function makeZipFile(zipName, entriesMap) {
    const zip = new root.JSZip();
    for (const [path, val] of Object.entries(entriesMap)) {
      zip.file(path, val);
    }
    const blob = await zip.generateAsync({ type: 'blob' });
    return new File([blob], zipName, { type: 'application/zip' });
  }

  async function runConversionOnFiles(fileList) {
    const analyzed = [];
    for (const f of fileList) {
      const det = await NS.FileDetection.inspectUploadedFile(f);
      if (!det.valid) throw new Error(det.error);
      analyzed.push(det);
    }
    return await NS.ConversionEngine.convertProject(analyzed, { ...DEFAULT_SETTINGS }, {});
  }

  function allHtmlContent(filesMap) {
    let out = '';
    for (const [p, f] of filesMap.entries()) {
      if (f.kind === 'text' && p.endsWith('.html')) out += `\n<!-- ${p} -->\n${f.content}`;
    }
    return out;
  }

  const TESTS = [
    {
      id: 'test-1-backend-php-class',
      name: 'Test 1: Exact Screenshot Backend PHP Class Regression (Zero PHP Leakage)',
      async run() {
        // Exact unclosed WordPress theme plugin-notice backend class from user screenshot!
        const backendPhp = `<?php
/**
 * Recommended Plugins Admin Notice Class
 * Intentionally omits closing PHP tag per WordPress Coding Standards.
 */
class Theme_Recommended_Plugins_Notice {
  private static function is_dismissed() {
    return (bool) get_user_meta( get_current_user_id(), 'theme_notice_dismissed', true );
  }

  private static function pending_plugins() {
    $installed = get_plugins();
    $recommended = array(
      array( 'slug' => 'elementor', 'file' => 'elementor/elementor.php' ),
      array( 'slug' => 'contact-form-7', 'file' => 'contact-form-7/wp-contact-form-7.php' ),
    );
    $pending = array();
    foreach ( $recommended as $plugin ) {
      if ( ! is_plugin_active( $plugin['file'] ) ) {
        $pending[] = $plugin;
      }
    }
    return $pending;
  }

  public static function register_assets() {
    $theme = wp_get_theme();
    wp_enqueue_style( 'notice-css', get_template_directory_uri() . '/assets/css/admin-notice.css', array(), $theme->get( 'Version' ) );
  }
}
add_action( 'admin_enqueue_scripts', array( 'Theme_Recommended_Plugins_Notice', 'register_assets' ) );
`;
        const zf = await makeZipFile('theme-with-notice.zip', {
          'mytheme/style.css': '/*\nTheme Name: Studio Clean\nVersion: 1.0\n*/\nbody { color: #111; }',
          'mytheme/inc/class-recommended-plugins.php': backendPhp,
          'mytheme/index.php': '<?php get_header(); ?><main><h1>Welcome to Studio Clean</h1></main><?php get_footer(); ?>',
          'mytheme/header.php': '<header><a href="<?php echo home_url(); ?>"><?php bloginfo("name"); ?></a></header>',
          'mytheme/footer.php': '<footer><p>Footer Clean</p></footer>',
        });
        const { files, report } = await runConversionOnFiles([zf]);
        const combined = allHtmlContent(files);
        const forbidden = ['private static function', 'get_user_meta', 'get_current_user_id', 'is_plugin_active', 'register_assets', 'get_plugins', 'wp_get_theme', 'Theme_Recommended_Plugins_Notice'];
        const leaked = forbidden.filter((s) => combined.includes(s));
        if (leaked.length) throw new Error(`PHP backend strings leaked into HTML: ${leaked.join(', ')}`);
        if (report.validation.hasPhpLeakage) throw new Error('Validator reported PHP leakage');
        if (report.metrics.backendPhpExcluded < 1) throw new Error('Backend PHP class was not recorded as excluded');
        return `0 PHP leaks; excluded ${report.metrics.backendPhpExcluded} backend file(s); confidence ${report.metrics.avgConfidence}%`;
      },
    },
    {
      id: 'test-2-basic-wp-theme',
      name: 'Test 2: Basic WordPress Theme Reconstruction (header + index + footer + style.css)',
      async run() {
        const zf = await makeZipFile('basic-theme.zip', {
          'basic/style.css': '/*\nTheme Name: Basic Press\nDescription: Minimal theme\n*/\n.hero-title { color: #056cb8; }',
          'basic/functions.php': '<?php add_action("wp_enqueue_scripts", function() { wp_enqueue_style("main", get_template_directory_uri() . "/style.css"); });',
          'basic/header.php': '<div class="theme-hdr"><a href="<?php echo home_url(); ?>"><?php bloginfo("name"); ?></a></div>',
          'basic/footer.php': '<div class="theme-ftr">Copyright Basic Press</div>',
          'basic/index.php': '<?php get_header(); ?><section class="hero-title"><h1>Hello Static Theme</h1></section><?php get_footer(); ?>',
        });
        const { files, report } = await runConversionOnFiles([zf]);
        const idx = files.get('index.html')?.content || '';
        if (!idx.includes('Hello Static Theme') || !idx.includes('theme-hdr') || !idx.includes('Copyright Basic Press')) {
          throw new Error('Header, main, or footer section missing in reconstructed index.html');
        }
        if (idx.includes('add_action') || idx.includes('wp_enqueue_style')) throw new Error('functions.php leaked into HTML');
        if (!files.has('assets/css/theme-style.css')) throw new Error('Theme style.css was not preserved');
        return `Reconstructed header+main+footer cleanly; preserved theme-style.css; confidence ${report.metrics.avgConfidence}%`;
      },
    },
    {
      id: 'test-3-multi-template',
      name: 'Test 3: Multi-Template Hierarchy (front-page, page, single, archive — no duplicates)',
      async run() {
        const zf = await makeZipFile('multi-theme.zip', {
          'mt/style.css': '/*\nTheme Name: Multi Theme\n*/\nbody{}',
          'mt/header.php': '<div class="hdr-once">TopBar</div>',
          'mt/footer.php': '<div class="ftr-once">BottomBar</div>',
          'mt/front-page.php': '<?php get_header(); get_header(); ?><section>Front Page Hero</section><?php get_footer(); ?>',
          'mt/page.php': '<?php get_header(); ?><article><h1><?php the_title(); ?></h1><?php the_content(); ?></article><?php get_footer(); ?>',
          'mt/single.php': '<?php get_header(); ?><article class="single-post"><h1><?php the_title(); ?></h1><?php the_content(); ?></article><?php get_footer(); ?>',
          'mt/archive.php': '<?php get_header(); ?><section><?php while(have_posts()): the_post(); ?><h2><?php the_title(); ?></h2><?php endwhile; ?></section><?php get_footer(); ?>',
        });
        const { files, report } = await runConversionOnFiles([zf]);
        const idx = files.get('index.html')?.content || '';
        const hdrMatches = (idx.match(/hdr-once/g) || []).length;
        if (!idx.includes('Front Page Hero')) throw new Error('front-page.php hierarchy not selected');
        if (hdrMatches !== 1) throw new Error(`Expected 1 header insertion, got ${hdrMatches}`);
        return `Selected front-page.php hierarchy; prevented duplicate header (${hdrMatches}); confidence ${report.metrics.avgConfidence}%`;
      },
    },
    {
      id: 'test-4-xml-plus-theme',
      name: 'Test 4: WordPress XML Export + Theme ZIP Combined',
      async run() {
        const xml = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:wp="http://wordpress.org/export/1.2/"><channel><title>Studio Combined</title><link>https://studio.test</link><item><title>About</title><wp:post_id>1</wp:post_id><wp:post_name>about</wp:post_name><wp:status>publish</wp:status><wp:post_type>page</wp:post_type><content:encoded><![CDATA[<p>About studio content.</p>]]></content:encoded></item><item><title>Launch Note</title><wp:post_id>2</wp:post_id><wp:post_name>launch-note</wp:post_name><wp:status>publish</wp:status><wp:post_type>post</wp:post_type><content:encoded><![CDATA[<p>Post body here.</p>]]></content:encoded></item></channel></rss>`;
        const xmlFile = new File([xml], 'export.xml', { type: 'application/xml' });
        const themeZip = await makeZipFile('studio-theme.zip', {
          'st/style.css': '/*\nTheme Name: Studio Theme\n*/\n.st-wrap{max-width:960px}',
          'st/page.php': '<div class="st-wrap"><h1><?php the_title(); ?></h1><?php the_content(); ?></div>',
          'st/single.php': '<div class="st-wrap single"><h1><?php the_title(); ?></h1><?php the_content(); ?></div>',
        });
        const { files, report } = await runConversionOnFiles([xmlFile, themeZip]);
        const aboutHtml = files.get('about/index.html')?.content || '';
        const postHtml = files.get('blog/launch-note/index.html')?.content || '';
        if (!aboutHtml.includes('st-wrap') || !aboutHtml.includes('About studio content.')) throw new Error('Theme page.php + XML content not merged');
        if (!postHtml.includes('Launch Note')) throw new Error('Blog post not mapped');
        return `Merged Theme + XML cleanly (${report.metrics.pages} page, ${report.metrics.posts} post, ${report.metrics.avgConfidence}% confidence)`;
      },
    },
    {
      id: 'test-5-backup-zip',
      name: 'Test 5: WordPress Backup ZIP (Theme + Custom Prefix SQL + Plugins Excluded)',
      async run() {
        const sql = `CREATE TABLE \`os9_options\` (option_id bigint, option_name varchar(191), option_value longtext, autoload varchar(20));
INSERT INTO \`os9_options\` VALUES (1, 'blogname', 'Backup Site', 'yes'), (2, 'siteurl', 'https://backup.test', 'yes');
CREATE TABLE \`os9_posts\` (ID bigint, post_author bigint, post_date datetime, post_date_gmt datetime, post_content longtext, post_title text, post_excerpt text, post_status varchar(20), comment_status varchar(20), ping_status varchar(20), post_password varchar(20), post_name varchar(200), to_ping text, pinged text, post_modified datetime, post_modified_gmt datetime, post_content_filtered longtext, post_parent bigint, guid varchar(255), menu_order int, post_type varchar(20), post_mime_type varchar(100), comment_count bigint);
INSERT INTO \`os9_posts\` (ID, post_title, post_content, post_name, post_status, post_type) VALUES (5, 'Services', '<p>Static consulting.</p>', 'services', 'publish', 'page');`;
        const backupZip = await makeZipFile('site-backup.zip', {
          'wp-config.php': '<?php define("DB_PASSWORD", "secret_never_leak");',
          'wp-content/plugins/woocommerce/woocommerce.php': '<?php class WooCommerce { public function init() {} }',
          'wp-content/themes/mytheme/style.css': '/*\nTheme Name: Backup Theme\n*/\nbody{margin:0}',
          'database.sql': sql,
        });
        const { files, report } = await runConversionOnFiles([backupZip]);
        const all = allHtmlContent(files);
        if (all.includes('secret_never_leak') || all.includes('WooCommerce')) throw new Error('Sensitive wp-config or plugin leaked');
        if (!files.has('services/index.html')) throw new Error('Custom-prefix SQL page not extracted');
        return `Detected prefix os9_, excluded wp-config & plugins, generated services/index.html`;
      },
    },
    {
      id: 'test-6-dynamic-php',
      name: 'Test 6: Dynamic PHP (Loops, WP_Query, Conditions, Shortcodes)',
      async run() {
        const zf = await makeZipFile('dynamic.zip', {
          'dyn/style.css': '/*\nTheme Name: Dynamic Theme\n*/\n',
          'dyn/index.php': '<?php $q = new WP_Query(array("posts_per_page"=>5)); if(is_user_logged_in()) { wp_login_form(); } echo do_shortcode("[contact-form-7]"); ?><main><h1>Dynamic Page</h1></main>',
        });
        const { files, report } = await runConversionOnFiles([zf]);
        const idx = files.get('index.html')?.content || '';
        if (idx.includes('WP_Query') || idx.includes('wp_login_form')) throw new Error('Dynamic PHP leaked into HTML');
        if (report.metrics.unsupportedCount < 1) throw new Error('Unsupported dynamic PHP functions were not reported');
        return `Zero raw PHP leaked; flagged ${report.metrics.unsupportedCount} unsupported dynamic feature(s)`;
      },
    },
    {
      id: 'test-7-invalid-php',
      name: 'Test 7: Invalid / Malformed PHP Syntax (Safe Error Reporting, Zero Leakage)',
      async run() {
        const badPhp = new File(['<?php function broken_func( { $x = "unclosed string'], 'broken-template.php', { type: 'application/x-httpd-php' });
        const { files, report } = await runConversionOnFiles([badPhp]);
        const all = allHtmlContent(files);
        if (all.includes('broken_func') || all.includes('unclosed string')) throw new Error('Invalid PHP leaked into output HTML');
        if (!report.diagnostics.parseErrors.length) throw new Error('Expected PHP syntax error to be recorded in diagnostics');
        return `Caught ${report.diagnostics.parseErrors.length} syntax error(s) cleanly with 0 leakage`;
      },
    },
    {
      id: 'test-8-large-export',
      name: 'Test 8: Large Multi-Page WordPress Export (50 Posts + 15 Pages)',
      async run() {
        let items = '';
        for (let i = 1; i <= 15; i++) {
          items += `<item><title>Page ${i}</title><wp:post_id>${i}</wp:post_id><wp:post_name>page-${i}</wp:post_name><wp:status>publish</wp:status><wp:post_type>page</wp:post_type><content:encoded><![CDATA[<p>Body content for page ${i}.</p>]]></content:encoded></item>`;
        }
        for (let j = 1; j <= 50; j++) {
          items += `<item><title>Article ${j}</title><wp:post_id>${100 + j}</wp:post_id><wp:post_name>article-${j}</wp:post_name><wp:status>publish</wp:status><wp:post_type>post</wp:post_type><content:encoded><![CDATA[<p>Article ${j} content with unicode: नमस्ते café.</p>]]></content:encoded></item>`;
        }
        const xml = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:wp="http://wordpress.org/export/1.2/"><channel><title>Large WP Site</title><link>https://large.test</link>${items}</channel></rss>`;
        const f = new File([xml], 'large-export.xml', { type: 'application/xml' });
        const t0 = performance.now();
        const { files, report } = await runConversionOnFiles([f]);
        const ms = Math.round(performance.now() - t0);
        if (report.metrics.pages !== 15 || report.metrics.posts !== 50) throw new Error(`Expected 15 pages & 50 posts, got ${report.metrics.pages}/${report.metrics.posts}`);
        if (report.validation.hasPhpLeakage) throw new Error('Unexpected PHP leak');
        return `Converted 15 pages + 50 posts (${files.size} total files) in ${ms}ms with ${report.metrics.avgConfidence}% confidence`;
      },
    },
  ];

  async function runAllRegressionTests() {
    const results = [];
    for (const t of TESTS) {
      try {
        const detail = await t.run();
        results.push({ id: t.id, name: t.name, passed: true, detail });
      } catch (err) {
        results.push({ id: t.id, name: t.name, passed: false, detail: err.message || String(err) });
      }
    }
    return results;
  }

  NS.RegressionSuite = { TESTS, runAllRegressionTests };
})(typeof window !== 'undefined' ? window : globalThis);
