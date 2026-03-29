export interface CreatePaymentParams {
  orderId: string;
  amount: number;
  description: string;
  returnUrl: string;
}

export interface CreatePaymentResult {
  paymentId: string;
  redirectUrl: string;
}

export interface PaymentStatus {
  status: "pending" | "paid" | "failed";
}

export interface PaymentProvider {
  createPayment(params: CreatePaymentParams): Promise<CreatePaymentResult>;
  checkPayment(paymentId: string): Promise<PaymentStatus>;
}
