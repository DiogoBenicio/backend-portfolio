import { BlockList, isIP } from "net";

// Fastify 5 não aceita mais `trustProxy: <número de hops>`: o par imediato
// precisa ser validado. O Nginx chega pela rede interna do Docker (faixa
// privada) e o gateway não é publicado no host, então confia-se apenas no
// primeiro hop (hop 0) quando ele vem de endereço privado/loopback.
const trusted = new BlockList();
trusted.addSubnet("10.0.0.0", 8, "ipv4");
trusted.addSubnet("172.16.0.0", 12, "ipv4");
trusted.addSubnet("192.168.0.0", 16, "ipv4");
trusted.addSubnet("127.0.0.0", 8, "ipv4");
trusted.addAddress("::1", "ipv6");
trusted.addSubnet("fc00::", 7, "ipv6");

export function trustFirstPrivateHop(address: string, hop: number): boolean {
  if (hop !== 0) return false;
  const bare = address.startsWith("::ffff:") ? address.slice(7) : address;
  const family = isIP(bare);
  if (family === 0) return false;
  return trusted.check(bare, family === 4 ? "ipv4" : "ipv6");
}
