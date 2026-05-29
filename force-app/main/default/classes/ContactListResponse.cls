public class ContactListResponse {
    
    public Integer totalSize;
    public Boolean done;
    public List<ContactRecord> records;
    
    public class ContactRecord {
        public String id;
        public String firstName;
        public String lastName;
        public String phone;
    }
}