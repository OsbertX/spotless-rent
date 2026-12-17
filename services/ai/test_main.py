from main import analyze_message, Message, analyze_image, ImagePayload
import base64,io
from PIL import Image
def test_flags_pre_viewing_momo_request():
    result=analyze_message(Message(text="Pay now by MoMo before viewing"))
    assert result["flagged"] is True
    assert "pre_viewing_payment" in result["signals"]
def test_does_not_flag_neutral_message():
    result=analyze_message(Message(text="Can we view the room on Saturday?"))
    assert result["flagged"] is False
def test_image_hash_is_stable_format():
    buffer=io.BytesIO();Image.new("RGB",(16,16),(20,40,60)).save(buffer,format="PNG")
    result=analyze_image(ImagePayload(image_base64=base64.b64encode(buffer.getvalue()).decode()))
    assert len(result["perceptual_hash"])==16
