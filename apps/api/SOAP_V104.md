# V104 — SOAP

## 1. Body › raw › SOAP
- Trong ô chọn kiểu của Body (raw) có thêm **SOAP**. Chọn SOAP thì:
  - hiện thanh SOAP: **Version** (SOAP 1.1 / 1.2), ô **SOAPAction**, nút **Insert envelope** (bọc nội dung đang có
    vào envelope, hoặc tạo envelope mới khi body trống);
  - header được ghi **thật** vào bảng Headers (mô tả "SOAP"), nên gửi lẻ, Collection Runner, monitor, code snippet,
    cURL, export đều đúng mà không cần gì thêm:
    - 1.1: `Content-Type: text/xml; charset=utf-8` + `SOAPAction: "<action>"`
    - 1.2: `Content-Type: application/soap+xml; charset=utf-8; action="<action>"` (không có SOAPAction)
  - đổi version thì namespace của envelope và header đổi theo; sửa SOAPAction thì header cập nhật ngay;
  - chọn kiểu khác (xml, json…) thì các header "SOAP" được gỡ ra.
- Import cURL của một lời gọi SOAP (envelope + SOAPAction) tự thành request SOAP.
- Về dữ liệu: vẫn là `body.mode='raw'`, `lang='xml'`, thêm `body.soap={version, action}`.

## 2. Import WSDL
- Import › **Or import a SOAP service from its WSDL (file or URL)…**: URL (vd. `https://host/Service.asmx?wsdl`),
  tên collection (tuỳ chọn), header Authorization (tuỳ chọn, cho WSDL cần đăng nhập), "Verify the TLS certificate"
  (bỏ chọn cho server nội bộ dùng chứng chỉ riêng).
- Cũng nhận: dán URL có `?wsdl` / `.wsdl` hoặc dán nội dung WSDL vào ô Import; chọn / kéo thả file `.wsdl`, `.xml`.
- Kết quả: một collection, **một folder cho mỗi port SOAP** (binding 1.1 và 1.2 riêng), **một request cho mỗi
  operation** với URL endpoint, SOAPAction, header đúng chuẩn và **envelope mẫu sinh từ XML Schema**:
  sequence / all / choice, complexContent extension (kế thừa), attribute, ref, enumeration (lấy giá trị đầu),
  kiểu có sẵn (string `?`, int `0`, boolean `false`, dateTime…), `<!--Optional:-->`, `<!--Zero or more repetitions:-->`,
  kiểu đệ quy được cắt. Hỗ trợ document/literal và RPC.
- Schema được import (`xsd:import` / `xsd:include` / `wsdl:import` có `schemaLocation`) được tải tương đối theo URL
  của WSDL (tối đa 25 tài liệu, 8 MB mỗi cái). Với WSDL dán dạng text, phần import tương đối không tải được — các
  phần tử đó thành `?`. Chỉ hỗ trợ WSDL 1.1 (WSDL 2.0 báo lỗi rõ).
- Code: `app/services/wsdl_import.py`, route `POST /api/import/wsdl`.

## 3. Đọc XML trong script
- `pm.response.xml()` và `xml2Json(text)` (như Postman): thuộc tính trong `$`, text cạnh thuộc tính/con trong `_`,
  thẻ lặp → mảng, tên giữ prefix (`'soap:Envelope'`).
  ```js
  const x = pm.response.xml();
  const c = x['s:Envelope']['s:Body'].GetCustomerResponse.customer;
  pm.test('name', () => pm.expect(c.name).to.equal('An'));
  pm.test('kind', () => pm.expect(c.$.kind).to.equal('person'));
  ```
- Bộ đọc XML không cần DOM (`frontend/public/aew-xml.js`) nên chạy được trong Worker của sandbox.
- Sửa kèm: `to.deep.equal` / `eql` trước so sánh bằng chuỗi JSON nên phụ thuộc thứ tự khoá — giờ so sánh theo cấu trúc
  như chai của Postman.

## 4. SOAP Fault
- Response XML là một SOAP Fault (1.1: faultcode / faultstring / faultactor / detail; 1.2: Code / Subcode / Reason /
  Role / Detail) → khung **SOAP Fault** đỏ phía trên body với Code, Reason, Actor, Detail.

Test: `tests/check_soap_v104.py` (server SOAP giả: import WSDL qua URL kèm XSD, gửi 1.1/1.2 kiểm tra header,
script xml2Json, SOAP Fault, đổi version, rời SOAP, cURL, dán WSDL). Mẫu: `tests/fixtures/wsdl/`.
