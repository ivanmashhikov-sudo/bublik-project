import type { PaymentProvider } from "./types";

export const MockPaymentProvider: PaymentProvider = {
  async createPayment({ orderId, amount }) {
    return {
      paymentId: `mock_${orderId}_${Date.now()}`,
      redirectUrl: `/checkout/mock-pay?amount=${amount}&order=${orderId}`,
    };
  },
  async checkPayment() {
    return { status: "paid" };
  },
};
