import { Injectable } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import { PedidosTransactions } from '../domain/pedidos-transactions';

@Injectable()
export class MongoPedidosTransactions extends PedidosTransactions {
  constructor(@InjectConnection() private readonly connection: Connection) {
    super();
    // Mongoose binds the ClientSession to every model operation in this async context.
    connection.base.set('transactionAsyncLocalStorage', true);
  }

  run<T>(work: () => Promise<T>): Promise<T> {
    return this.connection.transaction(work);
  }
}
