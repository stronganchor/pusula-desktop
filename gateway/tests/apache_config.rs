#[test]
fn http_redirect_preserves_cpanel_acme_validation() {
    let directives: Vec<_> = include_str!("../deploy/apache/cpanel-std.conf.example")
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty() && !line.starts_with('#'))
        .collect();
    assert_eq!(
        directives,
        [
            "RewriteEngine On",
            r"RewriteCond %{REQUEST_URI} !^/\.well-known/acme-challenge/[A-Za-z0-9_-]+$",
            "RewriteRule ^ https://pusula-backup.stronganchortech.com%{REQUEST_URI} [R=308,L,NE]",
        ]
    );
}
