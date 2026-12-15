/** One commit boundary for orders, counters, addresses and the cash journal. */
export abstract class PedidosTransactions {
  abstract run<T>(work: () => Promise<T>): Promise<T>;
}
