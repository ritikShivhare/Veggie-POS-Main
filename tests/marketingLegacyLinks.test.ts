import { expect, it } from 'vitest';
import { legacyRestaurantTarget } from '../src/features/marketing/hosting';
it('retains restaurant query and fragment details when moving legacy QR links',()=>{
 expect(legacyRestaurantTarget('https://www.aatmyampos.in/?tenant=synthetic&token=synthetic-token#test')).toBe('https://app.aatmyampos.in/?tenant=synthetic&token=synthetic-token#test');
 expect(legacyRestaurantTarget('https://www.aatmyampos.in/#access_token=synthetic')).toBe('https://app.aatmyampos.in/#access_token=synthetic');
});
it('keeps normal public and outreach URLs on Cloudflare',()=>{
 expect(legacyRestaurantTarget('https://www.aatmyampos.in/product?utm_source=whatsapp')).toBeNull();
 expect(legacyRestaurantTarget('https://www.aatmyampos.in/resources/kot-vs-kds#examples')).toBeNull();
});
