public class OrderResponse {
    
    public String orderId;
    public String status;
    public Date orderDate;
    public Decimal totalAmount;
    public List<Item> items;
    
    public class Item {
        public String productCode;
        public String name;
        public Integer quantity;
        public Decimal price;
    }
}