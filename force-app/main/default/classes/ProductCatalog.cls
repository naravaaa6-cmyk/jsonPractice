public class ProductCatalog {
    
    public String category;
    public List<Product> products;
    
    public class Product {
        public String id;
        public String name;
        public Decimal price;
        public Boolean available;
    }
}