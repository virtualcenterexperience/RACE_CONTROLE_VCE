"""VCE remote update tests: no public GitHub fallback or unverified installer."""
import pathlib,sys,unittest
from unittest.mock import patch
ROOT=pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/"agent"))
import vce_private_updates as updates
class PrivateUpdateTests(unittest.TestCase):
    def test_only_signed_private_urls(self):
        link="https://jitrxizvzamimbvfzuri.supabase.co/storage/v1/object/sign/vce-private-installers/v3.9.4/Race-Controle-VCE-Setup.exe?token=abc"
        self.assertTrue(updates.trusted_url(link))
        self.assertFalse(updates.trusted_url("https://github.com/virtualcenterexperience/RACE_CONTROLE_VCE/releases/latest"))
        self.assertFalse(updates.trusted_url("https://jitrxizvzamimbvfzuri.supabase.co/storage/v1/object/public/vce-private-installers/x.exe"))
    def test_unknown_device_no_updates(self):
        with patch.object(updates,"identity",return_value=None):
            self.assertIsNone(updates.check_release())
    def test_no_unsigned_download(self):
        with self.assertRaises(ValueError):
            updates.download_release({"sha256":"incorrect"},"installer.exe")
if __name__=="__main__":
    unittest.main()
