import { hash } from 'bcryptjs';

export const hashPassword = (password: string) => hash(password, 12);
