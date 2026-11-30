function ipv4(input: string): bigint {
  const octets = input.split(".");
  if (
    octets.length !== 4 ||
    octets.some((x) => !/^(0|[1-9]\d{0,2})$/.test(x) || Number(x) > 255)
  )
    throw Error("Invalid IPv4 address");
  return octets.reduce((n, x) => (n << 8n) + BigInt(x), 0n);
}

export function parseIP(input: string) {
  if (!input.includes(":")) return { bits: 32, value: ipv4(input) };
  let address = input.toLowerCase();
  if (address.includes(".")) {
    const i = address.lastIndexOf(":");
    const v = ipv4(address.slice(i + 1));
    address =
      address.slice(0, i + 1) +
      (v >> 16n).toString(16) +
      ":" +
      (v & 65535n).toString(16);
  }
  const halves = address.split("::");
  const left = halves[0] ? halves[0].split(":") : [];
  const right = halves[1] ? halves[1].split(":") : [];
  const missing = 8 - left.length - right.length;
  if (
    halves.length > 2 ||
    (halves.length === 2 ? missing < 1 : missing !== 0) ||
    [...left, ...right].some((x) => !/^[a-f\d]{1,4}$/.test(x))
  )
    throw Error("Invalid IPv6 address");
  return {
    bits: 128,
    value: [...left, ...Array<string>(missing).fill("0"), ...right].reduce(
      (n, x) => (n << 16n) + BigInt("0x" + x),
      0n,
    ),
  };
}

export function formatIP(n: bigint, bits: number) {
  const width = bits === 32 ? 8 : 16;
  const parts = Array.from({ length: bits / width }, (_, i) =>
    Number(
      (n >> BigInt(bits - width * (i + 1))) & ((1n << BigInt(width)) - 1n),
    ),
  );
  return parts
    .map((x) => x.toString(bits === 32 ? 10 : 16))
    .join(bits === 32 ? "." : ":");
}

export function cidr(input: string) {
  const parts = input.trim().split("/");
  const { bits, value } = parseIP(parts[0]);
  if (
    parts.length !== 2 ||
    !/^\d{1,3}$/.test(parts[1]) ||
    Number(parts[1]) > bits
  )
    throw Error("Invalid prefix length");
  const prefix = Number(parts[1]);
  const size = 1n << BigInt(bits - prefix);
  const first = value & ~(size - 1n);
  return {
    bits,
    prefix,
    size,
    first,
    last: first + size - 1n,
    network: formatIP(first, bits) + "/" + prefix,
  };
}
export const contains = (net: string, ip: string) => {
  const a = cidr(net),
    b = parseIP(ip);
  return a.bits === b.bits && a.first <= b.value && b.value <= a.last;
};
export const overlaps = (a: string, b: string) => {
  const x = cidr(a),
    y = cidr(b);
  return x.bits === y.bits && x.first <= y.last && y.first <= x.last;
};
export function describeCIDR(input: string) {
  const n = cidr(input);
  const hosts = n.bits === 32 && n.prefix <= 30;
  const format = (v: bigint) => formatIP(v, n.bits);
  return {
    Network: n.network,
    "First address": format(n.first + BigInt(hosts)),
    "Last address": format(n.last - BigInt(hosts)),
    [n.bits === 32 ? "Usable hosts" : "Address count"]: (
      n.size -
      2n * BigInt(hosts)
    ).toString(),
    ...(n.bits === 32
      ? {
          Broadcast: hosts ? format(n.last) : "—",
          "Subnet mask": format((1n << 32n) - n.size),
          "Wildcard mask": format(n.size - 1n),
        }
      : {}),
  };
}
export function planVLSM(input: string, requested: number[]) {
  const net = cidr(input);
  if (net.bits !== 32) throw Error("VLSM host planning requires IPv4");
  let start = net.first;
  return [...requested]
    .sort((a, b) => b - a)
    .map((hosts) => {
      if (!Number.isSafeInteger(hosts) || hosts < 1)
        throw Error("Enter positive host counts");
      const size = 1n << BigInt(Math.max(2, Math.ceil(Math.log2(hosts + 2))));
      if (start + size - 1n > net.last)
        throw Error("Requested subnets exceed the parent network");
      const result =
        formatIP(start, 32) + "/" + (32 - (size.toString(2).length - 1));
      start += size;
      return { hosts, network: result };
    });
}
export function aggregate(input: string[]) {
  const nets = input.map(cidr);
  if (!nets.length) return [];
  if (nets.some((x) => x.bits !== nets[0].bits))
    throw Error("Use one address family");
  const bits = nets[0].bits;
  const start = nets.reduce(
    (a, b) => (a < b.first ? a : b.first),
    nets[0].first,
  );
  const end = nets.reduce((a, b) => (a > b.last ? a : b.last), nets[0].last);
  const diff = start ^ end;
  const hostBits = diff === 0n ? 0 : diff.toString(2).length;
  return [
    formatIP((start >> BigInt(hostBits)) << BigInt(hostBits), bits) +
      "/" +
      (bits - hostBits),
  ];
}
