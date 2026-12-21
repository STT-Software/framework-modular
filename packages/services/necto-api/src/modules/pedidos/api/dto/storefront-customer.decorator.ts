import { Transform } from 'class-transformer';
import { ValidateBy, ValidateIf } from 'class-validator';
import { customerRules, trimCustomerValue } from '../../domain/storefront-customer';

export function CustomerField(field: keyof typeof customerRules): PropertyDecorator {
  const rule = customerRules[field];
  return (target, key) => {
    Transform(({ value, obj }) =>
      field === 'address' && obj.modality === 'pickup' ? undefined : trimCustomerValue(value),
    )(target, key);
    ValidateBy({
      name: field,
      validator: {
        validate: (value) => typeof value === 'string' && rule.valid(value),
        defaultMessage: () => rule.message,
      },
    })(target, key);
  };
}

export function DeliveryAddressField(): PropertyDecorator {
  return (target, key) => {
    ValidateIf((order: { modality?: string }) => order.modality === 'delivery')(target, key);
    CustomerField('address')(target, key);
  };
}
