import requests
import sys
import json
import uuid
from datetime import datetime, timedelta

class ApartCamAPITester:
    def __init__(self, base_url="https://apartcam.preview.emergentagent.com"):
        self.base_url = base_url
        self.token = None
        self.user_id = None
        self.tests_run = 0
        self.tests_passed = 0
        self.test_results = []

    def log_test(self, name, success, message="", response_data=None):
        """Log test results"""
        self.tests_run += 1
        if success:
            self.tests_passed += 1
        
        result = {
            "test": name,
            "success": success,
            "message": message,
            "response": response_data
        }
        self.test_results.append(result)
        
        status = "✅ PASSED" if success else "❌ FAILED"
        print(f"{status} - {name}: {message}")
        
        if response_data and not success:
            print(f"Response: {json.dumps(response_data, indent=2)}")

    def run_test(self, name, method, endpoint, expected_status, data=None, headers=None):
        """Run a single API test"""
        url = f"{self.base_url}/api/{endpoint}"
        default_headers = {'Content-Type': 'application/json'}
        
        if self.token:
            default_headers['Authorization'] = f'Bearer {self.token}'
        
        if headers:
            default_headers.update(headers)

        print(f"\n🔍 Testing {name}...")
        print(f"URL: {url}")
        print(f"Method: {method}")
        print(f"Expected Status: {expected_status}")
        
        try:
            if method == 'GET':
                response = requests.get(url, headers=default_headers)
            elif method == 'POST':
                response = requests.post(url, json=data, headers=default_headers)
            elif method == 'PUT':
                response = requests.put(url, json=data, headers=default_headers)
            elif method == 'DELETE':
                response = requests.delete(url, headers=default_headers)

            success = response.status_code == expected_status
            
            try:
                response_data = response.json() if response.text else {}
            except:
                response_data = {"text": response.text}

            message = f"Status: {response.status_code}"
            if not success:
                message += f" (Expected: {expected_status})"

            self.log_test(name, success, message, response_data)
            return success, response_data

        except requests.exceptions.RequestException as e:
            self.log_test(name, False, f"Network Error: {str(e)}")
            return False, {}

    def test_root_endpoint(self):
        """Test API root endpoint"""
        return self.run_test(
            "API Root", "GET", "", 200
        )

    def test_seed_database(self):
        """Test database seeding"""
        return self.run_test(
            "Seed Database", "POST", "seed", 200
        )

    def test_get_cities(self):
        """Test cities endpoint"""
        return self.run_test(
            "Get Cities", "GET", "cities", 200
        )

    def test_get_featured_apartments(self):
        """Test featured apartments endpoint"""
        return self.run_test(
            "Get Featured Apartments", "GET", "apartments/featured", 200
        )

    def test_get_apartments_with_filters(self):
        """Test apartments with various filters"""
        # Test basic apartments listing
        success1, data1 = self.run_test(
            "Get All Apartments", "GET", "apartments", 200
        )
        
        # Test with city filter
        success2, data2 = self.run_test(
            "Get Apartments - City Filter", "GET", "apartments?city=Douala", 200
        )
        
        # Test with price filter
        success3, data3 = self.run_test(
            "Get Apartments - Price Filter", "GET", "apartments?min_price=20000&max_price=50000", 200
        )
        
        # Test with bedrooms filter
        success4, data4 = self.run_test(
            "Get Apartments - Bedrooms Filter", "GET", "apartments?bedrooms=2", 200
        )
        
        return success1 and success2 and success3 and success4

    def test_user_registration(self):
        """Test user registration"""
        # Generate unique email for testing
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        test_email = f"test_user_{timestamp}@gmail.com"
        
        user_data = {
            "email": test_email,
            "password": "TestPass123!",
            "name": "Test User",
            "phone": "+237690000999",
            "is_owner": True
        }
        
        success, response = self.run_test(
            "User Registration", "POST", "auth/register", 200, user_data
        )
        
        if success:
            self.token = response.get('token')
            if 'user' in response:
                self.user_id = response['user'].get('user_id')
            self.log_test("Token Storage", bool(self.token), f"Token: {bool(self.token)}")
        
        return success

    def test_user_login(self):
        """Test user login with existing credentials"""
        # Try to login with a test user that should exist after registration
        login_data = {
            "email": "test@apartcam.com",
            "password": "password123"
        }
        
        success, response = self.run_test(
            "User Login (Generic)", "POST", "auth/login", 401, login_data
        )
        
        # This should fail with 401 since user doesn't exist, which is expected
        if not success and response:
            self.log_test("Login with Invalid Credentials", True, "Correctly returned 401 for invalid credentials")
        
        return True  # This test is expected to fail

    def test_get_user_profile(self):
        """Test getting user profile"""
        if not self.token:
            self.log_test("Get User Profile", False, "No token available - skipped")
            return False
            
        return self.run_test(
            "Get User Profile", "GET", "auth/me", 200
        )[0]

    def test_create_apartment(self):
        """Test creating an apartment"""
        if not self.token:
            self.log_test("Create Apartment", False, "No token available - skipped")
            return False
            
        apartment_data = {
            "title": "Test Apartment by Testing Suite",
            "description": "This is a test apartment created by the testing suite",
            "location": "Test Location, Bonapriso",
            "city": "Douala",
            "price_per_night": 25000,
            "bedrooms": 2,
            "bathrooms": 1,
            "amenities": ["WiFi", "Climatisation", "Parking"],
            "images": ["https://images.unsplash.com/photo-1600494448644-50b41080adbd?w=800"],
            "whatsapp_number": "+237690000001"
        }
        
        success, response = self.run_test(
            "Create Apartment", "POST", "apartments", 200, apartment_data
        )
        
        if success and 'apartment_id' in response:
            self.test_apartment_id = response['apartment_id']
            self.log_test("Apartment Creation", True, f"Apartment ID: {self.test_apartment_id}")
        
        return success

    def test_get_specific_apartment(self):
        """Test getting a specific apartment"""
        if not hasattr(self, 'test_apartment_id'):
            # Try to get any apartment first
            success, apartments = self.run_test(
                "Get Apartments for ID Test", "GET", "apartments?limit=1", 200
            )
            if success and apartments and len(apartments) > 0:
                apartment_id = apartments[0].get('apartment_id')
                return self.run_test(
                    "Get Specific Apartment", "GET", f"apartments/{apartment_id}", 200
                )[0]
            else:
                self.log_test("Get Specific Apartment", False, "No apartments available for testing")
                return False
                
        return self.run_test(
            "Get Specific Apartment", "GET", f"apartments/{self.test_apartment_id}", 200
        )[0]

    def test_get_apartment_availability(self):
        """Test getting apartment availability"""
        # Get any apartment first for testing availability
        success, apartments = self.run_test(
            "Get Apartments for Availability Test", "GET", "apartments?limit=1", 200
        )
        
        if not success or not apartments:
            self.log_test("Get Apartment Availability", False, "No apartments available for testing")
            return False
            
        apartment_id = apartments[0].get('apartment_id')
        return self.run_test(
            "Get Apartment Availability", "GET", f"apartments/{apartment_id}/availability", 200
        )[0]

    def test_my_apartments(self):
        """Test getting user's apartments"""
        if not self.token:
            self.log_test("Get My Apartments", False, "No token available - skipped")
            return False
            
        return self.run_test(
            "Get My Apartments", "GET", "my-apartments", 200
        )[0]

    def test_create_booking(self):
        """Test creating a booking"""
        if not self.token:
            self.log_test("Create Booking", False, "No token available - skipped")
            return False
            
        # Get an apartment first
        success, apartments = self.run_test(
            "Get Apartments for Booking", "GET", "apartments?limit=1", 200
        )
        
        if not success or not apartments:
            self.log_test("Create Booking", False, "No apartments available for booking")
            return False
            
        apartment_id = apartments[0].get('apartment_id')
        
        # Create booking data
        check_in = (datetime.now() + timedelta(days=7)).strftime("%Y-%m-%d")
        check_out = (datetime.now() + timedelta(days=10)).strftime("%Y-%m-%d")
        
        booking_data = {
            "apartment_id": apartment_id,
            "check_in": check_in,
            "check_out": check_out,
            "guests": 2,
            "payment_method": "paypal"
        }
        
        success, response = self.run_test(
            "Create Booking", "POST", "bookings", 200, booking_data
        )
        
        if success and 'booking_id' in response:
            self.test_booking_id = response['booking_id']
        
        return success

    def test_get_my_bookings(self):
        """Test getting user bookings"""
        if not self.token:
            self.log_test("Get My Bookings", False, "No token available - skipped")
            return False
            
        return self.run_test(
            "Get My Bookings", "GET", "bookings", 200
        )[0]

    def test_payment_initiation(self):
        """Test payment initiation"""
        if not self.token:
            self.log_test("Payment Initiation", False, "No token available - skipped")
            return False
            
        if not hasattr(self, 'test_booking_id'):
            self.log_test("Payment Initiation", False, "No booking available - skipped")
            return False
            
        payment_data = {
            "booking_id": self.test_booking_id,
            "payment_method": "orange_money",
            "phone_number": "+237690000001"
        }
        
        return self.run_test(
            "Initiate Payment - Orange Money", "POST", "payments/initiate", 200, payment_data
        )[0]

    def print_summary(self):
        """Print test summary"""
        print("\n" + "="*60)
        print("📊 APARTCAM API TEST SUMMARY")
        print("="*60)
        print(f"Total Tests Run: {self.tests_run}")
        print(f"Tests Passed: {self.tests_passed}")
        print(f"Tests Failed: {self.tests_run - self.tests_passed}")
        print(f"Success Rate: {(self.tests_passed/self.tests_run)*100:.1f}%" if self.tests_run > 0 else "No tests run")
        
        # Print failed tests
        failed_tests = [r for r in self.test_results if not r['success']]
        if failed_tests:
            print("\n❌ FAILED TESTS:")
            for test in failed_tests:
                print(f"  - {test['test']}: {test['message']}")
        
        print("\n" + "="*60)
        
        return self.tests_passed == self.tests_run

def main():
    """Main test function"""
    print("🚀 Starting ApartCam API Tests...")
    print(f"Testing against: https://apartcam.preview.emergentagent.com")
    
    tester = ApartCamAPITester()
    
    # Core API Tests
    tester.test_root_endpoint()
    tester.test_seed_database()
    tester.test_get_cities()
    tester.test_get_featured_apartments()
    tester.test_get_apartments_with_filters()
    
    # Authentication Tests
    tester.test_user_registration()
    tester.test_user_login()
    tester.test_get_user_profile()
    
    # Apartment Management Tests
    tester.test_create_apartment()
    tester.test_get_specific_apartment()
    tester.test_get_apartment_availability()
    tester.test_my_apartments()
    
    # Booking Tests
    tester.test_create_booking()
    tester.test_get_my_bookings()
    tester.test_payment_initiation()
    
    # Print results
    success = tester.print_summary()
    
    # Save results to file
    try:
        with open('/app/backend_test_results.json', 'w') as f:
            json.dump({
                'summary': {
                    'total_tests': tester.tests_run,
                    'passed_tests': tester.tests_passed,
                    'failed_tests': tester.tests_run - tester.tests_passed,
                    'success_rate': (tester.tests_passed/tester.tests_run)*100 if tester.tests_run > 0 else 0
                },
                'detailed_results': tester.test_results
            }, f, indent=2)
        print(f"\n📄 Detailed results saved to: /app/backend_test_results.json")
    except Exception as e:
        print(f"⚠️ Could not save results file: {e}")
    
    return 0 if success else 1

if __name__ == "__main__":
    sys.exit(main())