#!/usr/bin/perl
# Servidor estático mínimo para testar o app localmente (Perl do Git Bash, sem módulos extras).
# Uso:  perl tools/servir.pl [porta] [pasta]   → http://localhost:8080
use strict; use warnings; use IO::Socket::INET;
my $porta = $ARGV[0] || 8080;
my $raiz  = $ARGV[1] || do { (my $d = __FILE__) =~ s{[\\/]tools[\\/][^\\/]+$}{}; ($d eq __FILE__ ? '.' : $d) . '/app' };
my %tipo = (html => 'text/html; charset=utf-8', js => 'text/javascript; charset=utf-8', css => 'text/css; charset=utf-8',
  svg => 'image/svg+xml', json => 'application/json', webmanifest => 'application/manifest+json', png => 'image/png', jpg => 'image/jpeg');
my $srv = IO::Socket::INET->new(LocalAddr => '127.0.0.1', LocalPort => $porta, Listen => 10, ReuseAddr => 1) or die "porta $porta: $!";
$| = 1; print "Jardim Digital em http://localhost:$porta  (pasta: $raiz)\n";
while (my $c = $srv->accept) {
  my $req = <$c> // next; while (my $l = <$c>) { last if $l =~ /^\r?\n$/ }
  my ($caminho) = $req =~ m{^GET\s+(\S+)} or do { close $c; next };
  $caminho =~ s/\?.*//; $caminho =~ s/%([0-9A-Fa-f]{2})/chr hex $1/ge; $caminho .= 'index.html' if $caminho =~ m{/$};
  if ($caminho =~ /\.\./) { print $c "HTTP/1.0 403 Forbidden\r\n\r\n"; close $c; next }
  my $arq = "$raiz$caminho";
  if (open my $fh, '<:raw', $arq) {
    local $/; my $corpo = <$fh>; close $fh;
    my ($ext) = $arq =~ /\.(\w+)$/; my $ct = $tipo{lc($ext // '')} // 'application/octet-stream';
    print $c "HTTP/1.0 200 OK\r\nContent-Type: $ct\r\nContent-Length: " . length($corpo) . "\r\nCache-Control: no-store\r\n\r\n$corpo";
  } else { print $c "HTTP/1.0 404 Not Found\r\nContent-Type: text/plain\r\n\r\nnao encontrado: $caminho" }
  close $c; print "$caminho\n";
}
