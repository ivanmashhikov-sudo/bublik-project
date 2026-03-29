import { MockPaymentProvider } from "./mock-provider";
// Позже замени на реального провайдера:
// import { YooKassaProvider } from './yookassa-provider'
// import { CloudPaymentsProvider } from './cloudpayments-provider'

export const paymentProvider = MockPaymentProvider;
// Когда клиент выберет систему — меняешь только эту строку
