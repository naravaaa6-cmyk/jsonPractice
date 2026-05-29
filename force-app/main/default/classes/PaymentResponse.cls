public class PaymentResponse {
    
    public String transactionId;
    public String status;
    public Decimal amount;
    public String currency;
    public Datetime processedAt;
    public Metadata metadata;
    
    public class Metadata {
        public String paymentMethod;
        public String cardType;
        public String last4Digits;
    }
}