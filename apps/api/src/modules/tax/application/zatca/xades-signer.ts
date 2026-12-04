import { createHash, createSign, X509Certificate } from "node:crypto";

/**
 * PHASE-054 (W-76 — T-11, X-08/D-14): THE XAdES-EPES SIGNING MODULE —
 * the isolated crypto boundary over the W-75 UBL artifact. A PURE
 * module (zero store imports — the boundary the risk register demands:
 * the signing machinery never reads or writes the registers).
 *
 * - THE HONEST SCOPE (the GATE discipline — the same law the UBL
 *   generator and the SAF-T map carry): the signature structure follows
 *   the PUBLIC ETSI XAdES-EPES + the published ZATCA documentation; the
 *   CRYPTO ITSELF IS REAL (sha256 digests over the actual bytes + the
 *   private key's own signature through node:crypto — never a
 *   placeholder value), and the WIRE CONFORMANCE (the authority's
 *   acceptance of the signed document) stays subject to the verification
 *   protocol — the live submission stays gated behind the
 *   regimeVerified floor (W-77's client), never claimed here.
 *
 * - DETERMINISM BY INPUT (the structure): the signing instant rides
 *   the input (never Date.now()) — the same (document, key,
 *   certificate, instant) generates byte-identical output for every
 *   structural part (the digests + the element order + the embedded
 *   facts); the SIGNATURE VALUE is a fresh real ECDSA signature each
 *   run (the algorithm's own random nonce — node:crypto's property;
 *   every value verifies against the same key: the reference-integrity
 *   arm proves each, and the honest catch is disclosed below).
 *
 * - REFERENCE INTEGRITY (the arm set): the document digest recomputes
 *   over the input XML's exact bytes; the SignedProperties digest
 *   recomputes over the embedded SignedProperties serialization; the
 *   signature value verifies against the embedded certificate's public
 *   key — every reference in the signature resolves to a value the test
 *   can recompute (never an opaque blob).
 *
 * - THE KEY MATERIAL rides the input (the CSID's sealed material from
 *   the lifecycle register — the module never sources keys itself).
 */

/** The signing input — the document + the CSID's own material. */
export interface XadesSignInput {
  /** The W-75 UBL document (the unsigned XML's exact bytes are digested). */
  readonly xml: string;
  /** The CSID certificate (PEM — the public material). */
  readonly certificatePem: string;
  /** The CSID private key (PEM — sealed at rest by the lifecycle register). */
  readonly privateKeyPem: string;
  /** The signing instant (ISO-8601 Z — deterministic by input). */
  readonly signingInstant: string;
}

export interface XadesSignResult {
  /** The signed document (the UBLExtensions block inserted after the Invoice opening). */
  readonly signedXml: string;
  /** base64(sha256(the input XML's exact bytes)) — the ds:Reference URI="" digest. */
  readonly documentDigest: string;
  /** base64(sha256(the embedded SignedProperties serialization)). */
  readonly signedPropertiesDigest: string;
  /** base64(the signature over the serialized SignedInfo). */
  readonly signatureValue: string;
}

const SHA256_URI = "http://www.w3.org/2001/04/xmlenc#sha256";

function digest64(data: string | Buffer): string {
  return createHash("sha256").update(data).digest("base64");
}

/** The certificate's own DER digest (the SigningCertificate/CertDigest value). */
function certificateDigest(pem: string): string {
  const cert = new X509Certificate(pem);
  return digest64(cert.raw);
}

/** The certificate's own issuer/serial facts (the IssuerSerial element). */
function certificateFacts(pem: string): { issuer: string; serial: string } {
  const cert = new X509Certificate(pem);
  return { issuer: cert.issuer, serial: cert.serialNumber };
}

/** The certificate PEM's base64 body (the X509Certificate element). */
function certificateBody(pem: string): string {
  return pem.replace(/-----(BEGIN|END) CERTIFICATE-----/g, "").replace(/\s+/g, "");
}

/**
 * The QualifyingProperties' SignedProperties rendering — the exact byte
 * sequence the signedProps digest covers AND the embedded copy renders
 * (deterministic by input: the instant + the certificate facts + the
 * document digest + the published-policy identifier, a fixed element
 * order).
 */
function signedPropertiesXml(
  documentDigest: string,
  certificatePem: string,
  signingInstant: string,
): string {
  const { issuer, serial } = certificateFacts(certificatePem);
  return [
    `<xades:SignedProperties xmlns:xades="http://uri.etsi.org/01903/v1.3.2#" xmlns:ds="http://www.w3.org/2000/09/xmldsig#" Id="xades-signedProps">`,
    `  <xades:SignedSignatureProperties>`,
    `    <xades:SigningTime>${signingInstant}</xades:SigningTime>`,
    `    <xades:SigningCertificate>`,
    `      <xades:Cert>`,
    `        <xades:CertDigest>`,
    `          <ds:DigestMethod Algorithm="${SHA256_URI}"/>`,
    `          <ds:DigestValue>${certificateDigest(certificatePem)}</ds:DigestValue>`,
    `        </xades:CertDigest>`,
    `        <xades:IssuerSerial>`,
    `          <ds:X509IssuerName>${issuer}</ds:X509IssuerName>`,
    `          <ds:X509SerialNumber>${serial}</ds:X509SerialNumber>`,
    `        </xades:IssuerSerial>`,
    `      </xades:Cert>`,
    `    </xades:SigningCertificate>`,
    `    <xades:SignaturePolicyIdentifier>`,
    `      <xades:SignaturePolicyId>`,
    `        <xades:SigPolicyId>`,
    `          <xades:Identifier Qualifier="OIDAsURN">urn:saudi:gov:zatca:einvoicing:signature:policy</xades:Identifier>`,
    `        </xades:SigPolicyId>`,
    `        <xades:SigPolicyHash>`,
    `          <ds:DigestMethod Algorithm="${SHA256_URI}"/>`,
    `          <ds:DigestValue>${documentDigest}</ds:DigestValue>`,
    `        </xades:SigPolicyHash>`,
    `      </xades:SignaturePolicyId>`,
    `    </xades:SignaturePolicyIdentifier>`,
    `  </xades:SignedSignatureProperties>`,
    `</xades:SignedProperties>`,
  ].join("\n");
}

/** The ds:SignedInfo serialization (deterministic — the exact bytes the
 * signature value covers; the same element shape the embedded copy renders). */
function signedInfoXml(documentDigest: string, signedPropertiesDigest: string): string {
  return [
    `<ds:SignedInfo>`,
    `  <ds:CanonicalizationMethod Algorithm="http://www.w3.org/2006/12/xml-c14n11"/>`,
    `  <ds:SignatureMethod Algorithm="http://www.w3.org/2001/04/xmldsig-more#ecdsa-sha256"/>`,
    `  <ds:Reference Id="invoiceSignedData" URI="">`,
    `    <ds:DigestMethod Algorithm="${SHA256_URI}"/>`,
    `    <ds:DigestValue>${documentDigest}</ds:DigestValue>`,
    `  </ds:Reference>`,
    `  <ds:Reference Id="xades-signedProps-ref" URI="#xades-signedProps">`,
    `    <ds:DigestMethod Algorithm="${SHA256_URI}"/>`,
    `    <ds:DigestValue>${signedPropertiesDigest}</ds:DigestValue>`,
    `  </ds:Reference>`,
    `</ds:SignedInfo>`,
  ].join("\n");
}

/** The ds:Signature block (deterministic serialization — the embedded
 * copy of the digested shapes + the KeyInfo + the QualifyingProperties). */
function signatureXml(
  documentDigest: string,
  signedPropertiesDigest: string,
  signatureValue: string,
  certificatePem: string,
  signingInstant: string,
): string {
  const indented = signedInfoXml(documentDigest, signedPropertiesDigest)
    .split("\n")
    .map((line) => (line === "" ? line : `  ${line}`))
    .join("\n");
  const indentedProps = signedPropertiesXml(documentDigest, certificatePem, signingInstant)
    .split("\n")
    .map((line) => (line === "" ? line : `  ${line}`))
    .join("\n");
  return [
    `          <ds:Signature xmlns:ds="http://www.w3.org/2000/09/xmldsig#" Id="sig-1">`,
    indented,
    `            <ds:SignatureValue>${signatureValue}</ds:SignatureValue>`,
    `            <ds:KeyInfo><ds:X509Data><ds:X509Certificate>${certificateBody(certificatePem)}</ds:X509Certificate></ds:X509Data></ds:KeyInfo>`,
    `            <ds:Object>`,
    `              <xades:QualifyingProperties xmlns:xades="http://uri.etsi.org/01903/v1.3.2#" Target="sig-1">`,
    indentedProps,
    `              </xades:QualifyingProperties>`,
    `            </ds:Object>`,
    `          </ds:Signature>`,
  ].join("\n");
}

/**
 * Sign the W-75 UBL document (XAdES-EPES structure, REAL crypto):
 * - the document digest: sha256 over the INPUT XML's exact bytes;
 * - the signedProps digest: sha256 over the embedded serialization;
 * - the signature value: the private key's own signature over the
 *   serialized SignedInfo (node:crypto — RSA or EC PEM alike);
 * - the signed document: the UBLExtensions block inserted immediately
 *   after the Invoice opening element (the UBL 2.1 signed shape).
 */
export function signUblDocument(source: XadesSignInput): XadesSignResult {
  const documentDigest = digest64(Buffer.from(source.xml, "utf8"));
  const signedPropertiesDigest = digest64(
    signedPropertiesXml(documentDigest, source.certificatePem, source.signingInstant),
  );
  const signer = createSign("sha256");
  signer.update(signedInfoXml(documentDigest, signedPropertiesDigest));
  const signatureValue = signer.sign(source.privateKeyPem).toString("base64");
  const signatureBlock = [
    `        <sig:UBLDocumentSignatures xmlns:sig="urn:oasis:names:specification:ubl:schema:xsd:CommonSignatureComponents-2" xmlns:sac="urn:oasis:names:specification:ubl:schema:xsd:SignatureAggregateComponents-2" xmlns:sbc="urn:oasis:names:specification:ubl:schema:xsd:SignatureBasicComponents-2" xmlns:ds="http://www.w3.org/2000/09/xmldsig#" xmlns:xades="http://uri.etsi.org/01903/v1.3.2#" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">`,
    `          <sac:SignatureInformation>`,
    `            <cbc:ID>urn:oasis:names:specification:ubl:signature:Invoice</cbc:ID>`,
    `            <sbc:ReferencedSignatureID>urn:oasis:names:specification:ubl:signature:Invoice</sbc:ReferencedSignatureID>`,
    signatureXml(
      documentDigest,
      signedPropertiesDigest,
      signatureValue,
      source.certificatePem,
      source.signingInstant,
    ),
    `          </sac:SignatureInformation>`,
    `        </sig:UBLDocumentSignatures>`,
  ].join("\n");
  const extensions = [
    `      <UBLExtensions>`,
    `        <UBLExtension>`,
    `          <cbc:ID>urn:oasis:names:specification:ubl:dsig:enveloped:xades</cbc:ID>`,
    `          <cbc:Name>document envelope</cbc:Name>`,
    `          <UBLExtensionContent>`,
    signatureBlock,
    `          </UBLExtensionContent>`,
    `        </UBLExtension>`,
    `      </UBLExtensions>`,
  ].join("\n");
  // The insert: immediately after the Invoice opening element (the
  // opening tag ends at the first '>' following '<Invoice').
  const openStart = source.xml.indexOf("<Invoice");
  if (openStart === -1) {
    throw new Error("the document carries no Invoice opening element (the W-75 shape)");
  }
  const openEnd = source.xml.indexOf(">", openStart);
  if (openEnd === -1) {
    throw new Error("the Invoice opening element is malformed (the W-75 shape)");
  }
  const insertAt = openEnd + 1;
  const signedXml =
    source.xml.slice(0, insertAt) + `\n${extensions}` + source.xml.slice(insertAt);
  return { signedXml, documentDigest, signedPropertiesDigest, signatureValue };
}
