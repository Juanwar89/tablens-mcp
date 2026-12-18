#include <array>
#include <cctype>
#include <chrono>
#include <cstdint>
#include <cstdlib>
#include <iomanip>
#include <iostream>
#include <iterator>
#include <sstream>
#include <string>
#include <string_view>

namespace tablens {

struct RedactionCounts {
  size_t jwt = 0;
  size_t github_token = 0;
  size_t aws_key = 0;
  size_t google_api_key = 0;
  size_t api_key = 0;
  size_t bearer = 0;
  size_t auth_header = 0;
  size_t credit_card = 0;

  size_t total() const {
    return jwt + github_token + aws_key + google_api_key + api_key + bearer + auth_header + credit_card;
  }
};

struct RedactionResult {
  std::string text;
  RedactionCounts counts;
};

inline bool isAlnumAscii(char c) {
  return (c >= '0' && c <= '9') || (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z');
}

inline bool isUpperAlnumAscii(char c) {
  return (c >= '0' && c <= '9') || (c >= 'A' && c <= 'Z');
}

inline bool isDigitAscii(char c) {
  return c >= '0' && c <= '9';
}

inline bool isBase64UrlChar(char c) {
  return isAlnumAscii(c) || c == '-' || c == '_';
}

inline bool isTokenChar(char c) {
  return isAlnumAscii(c) || c == '_' || c == '-' || c == '.' || c == '+' || c == '/' || c == '=';
}

inline bool eqIgnoreCaseAt(std::string_view sv, size_t pos, std::string_view target) {
  if (pos + target.size() > sv.size()) return false;
  for (size_t i = 0; i < target.size(); ++i) {
    const char a = static_cast<char>(std::tolower(static_cast<unsigned char>(sv[pos + i])));
    const char b = static_cast<char>(std::tolower(static_cast<unsigned char>(target[i])));
    if (a != b) return false;
  }
  return true;
}

inline bool startsWithAt(std::string_view sv, size_t pos, std::string_view prefix) {
  return pos + prefix.size() <= sv.size() && sv.substr(pos, prefix.size()) == prefix;
}

bool passesLuhn(std::string_view digits) {
  if (digits.size() < 13 || digits.size() > 19) return false;
  bool anyNonZero = false;
  for (char c : digits) {
    if (c != '0') {
      anyNonZero = true;
      break;
    }
  }
  if (!anyNonZero) return false;

  int sum = 0;
  bool doubleDigit = false;
  for (size_t idx = digits.size(); idx > 0; --idx) {
    int d = digits[idx - 1] - '0';
    if (doubleDigit) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    doubleDigit = !doubleDigit;
  }
  return (sum % 10) == 0;
}

size_t matchAuthHeader(std::string_view sv, size_t pos, std::string& replacementOut) {
  if (pos > 0) {
    const char prev = sv[pos - 1];
    if (isAlnumAscii(prev) || prev == '_' || prev == '-') return 0;
  }

  static constexpr std::array<std::string_view, 3> kHeaders = {"Authorization:", "Set-Cookie:", "Cookie:"};
  for (std::string_view hdr : kHeaders) {
    if (eqIgnoreCaseAt(sv, pos, hdr)) {
      size_t j = pos + hdr.size();
      while (j < sv.size() && (sv[j] == ' ' || sv[j] == '\t')) {
        ++j;
      }
      const size_t valStart = j;
      while (j < sv.size()) {
        const char c = sv[j];
        if (c == '\r' || c == '\n' || c == '"' || c == '\'') break;
        ++j;
      }
      if (j > valStart) {
        std::string_view val = sv.substr(valStart, j - valStart);
        if (val.find("[REDACTED:") != std::string_view::npos) {
          return 0;
        }
        replacementOut = std::string(sv.substr(pos, hdr.size())) + " [REDACTED:AUTH_HEADER]";
        return j - pos;
      }
    }
  }
  return 0;
}

size_t matchBearer(std::string_view sv, size_t pos) {
  if (pos > 0) {
    const char prev = sv[pos - 1];
    if (isAlnumAscii(prev) || prev == '_') return 0;
  }
  if (!eqIgnoreCaseAt(sv, pos, "Bearer")) return 0;
  size_t j = pos + 6;
  if (j >= sv.size() || (sv[j] != ' ' && sv[j] != '\t')) return 0;
  while (j < sv.size() && (sv[j] == ' ' || sv[j] == '\t')) {
    ++j;
  }
  const size_t tokStart = j;
  while (j < sv.size() && isTokenChar(sv[j])) {
    ++j;
  }
  if (j - tokStart >= 8) {
    return j - pos;
  }
  return 0;
}

size_t matchJwt(std::string_view sv, size_t pos) {
  if (pos > 0) {
    const char prev = sv[pos - 1];
    if (isAlnumAscii(prev) || prev == '_' || prev == '.') return 0;
  }
  if (!startsWithAt(sv, pos, "eyJ")) return 0;
  size_t j = pos;
  while (j < sv.size() && isBase64UrlChar(sv[j])) ++j;
  if (j - pos < 8 || j >= sv.size() || sv[j] != '.') return 0;
  ++j;
  const size_t p2Start = j;
  while (j < sv.size() && isBase64UrlChar(sv[j])) ++j;
  if (j - p2Start < 8 || j >= sv.size() || sv[j] != '.') return 0;
  ++j;
  const size_t p3Start = j;
  while (j < sv.size() && isBase64UrlChar(sv[j])) ++j;
  if (j - p3Start < 8) return 0;
  if (j < sv.size() && sv[j] == '.') return 0;
  return j - pos;
}

size_t matchGithubToken(std::string_view sv, size_t pos) {
  if (pos > 0) {
    const char prev = sv[pos - 1];
    if (isAlnumAscii(prev) || prev == '_') return 0;
  }
  static constexpr std::array<std::string_view, 6> kPrefixes = {
      "github_pat_", "ghp_", "gho_", "ghu_", "ghs_", "ghr_"};
  for (std::string_view p : kPrefixes) {
    if (startsWithAt(sv, pos, p)) {
      size_t j = pos + p.size();
      while (j < sv.size() && (isAlnumAscii(sv[j]) || sv[j] == '_')) {
        ++j;
      }
      if (j - (pos + p.size()) >= 20) {
        return j - pos;
      }
      return 0;
    }
  }
  return 0;
}

size_t matchAwsKey(std::string_view sv, size_t pos) {
  if (pos > 0 && (isAlnumAscii(sv[pos - 1]) || sv[pos - 1] == '_')) return 0;
  if (!startsWithAt(sv, pos, "AKIA") && !startsWithAt(sv, pos, "ASIA")) return 0;
  if (pos + 20 > sv.size()) return 0;
  for (size_t i = pos + 4; i < pos + 20; ++i) {
    if (!isUpperAlnumAscii(sv[i])) return 0;
  }
  if (pos + 20 < sv.size() && (isAlnumAscii(sv[pos + 20]) || sv[pos + 20] == '_')) return 0;
  return 20;
}

size_t matchGoogleApiKey(std::string_view sv, size_t pos) {
  if (pos > 0 && (isAlnumAscii(sv[pos - 1]) || sv[pos - 1] == '_' || sv[pos - 1] == '-')) return 0;
  if (!startsWithAt(sv, pos, "AIza")) return 0;
  if (pos + 39 > sv.size()) return 0;
  for (size_t i = pos + 4; i < pos + 39; ++i) {
    if (!isBase64UrlChar(sv[i])) return 0;
  }
  if (pos + 39 < sv.size() && isBase64UrlChar(sv[pos + 39])) return 0;
  return 39;
}

size_t matchApiKey(std::string_view sv, size_t pos) {
  if (pos > 0 && (isAlnumAscii(sv[pos - 1]) || sv[pos - 1] == '_' || sv[pos - 1] == '-')) return 0;
  static constexpr std::array<std::string_view, 7> kPrefixes = {
      "sk-proj-", "sk_live_", "sk_test_", "pk_live_", "pk_test_", "rk_live_", "sk-"};
  for (std::string_view p : kPrefixes) {
    if (startsWithAt(sv, pos, p)) {
      size_t j = pos + p.size();
      while (j < sv.size() && isBase64UrlChar(sv[j])) {
        ++j;
      }
      if (j - (pos + p.size()) >= 16) {
        return j - pos;
      }
      return 0;
    }
  }
  return 0;
}

size_t matchCreditCard(std::string_view sv, size_t pos) {
  if (pos > 0) {
    const char prev = sv[pos - 1];
    if (isDigitAscii(prev) || isAlnumAscii(prev) || prev == '.') return 0;
  }
  if (!isDigitAscii(sv[pos])) return 0;

  std::string digits;
  digits.reserve(20);
  size_t j = pos;
  size_t lastDigitPos = pos;

  while (j < sv.size() && digits.size() <= 20) {
    const char c = sv[j];
    if (isDigitAscii(c)) {
      digits.push_back(c);
      lastDigitPos = j;
      ++j;
    } else if ((c == ' ' || c == '-') && j + 1 < sv.size() && isDigitAscii(sv[j + 1])) {
      ++j;
    } else {
      break;
    }
  }

  const size_t endPos = lastDigitPos + 1;
  if (endPos < sv.size() && (isAlnumAscii(sv[endPos]) || sv[endPos] == '.')) return 0;
  if (!passesLuhn(digits)) return 0;
  return endPos - pos;
}

RedactionResult redactText(std::string_view input) {
  RedactionResult out;
  out.text.reserve(input.size());

  size_t i = 0;
  const size_t n = input.size();
  while (i < n) {
    const char c = input[i];

    if (c == 'A' || c == 'a' || c == 'C' || c == 'c' || c == 'S' || c == 's') {
      std::string hdrRep;
      if (const size_t len = matchAuthHeader(input, i, hdrRep)) {
        out.text += hdrRep;
        ++out.counts.auth_header;
        i += len;
        continue;
      }
    }

    if (c == 'B' || c == 'b') {
      if (const size_t len = matchBearer(input, i)) {
        out.text += "Bearer [REDACTED:BEARER]";
        ++out.counts.bearer;
        i += len;
        continue;
      }
    }

    if (c == 'e') {
      if (const size_t len = matchJwt(input, i)) {
        out.text += "[REDACTED:JWT]";
        ++out.counts.jwt;
        i += len;
        continue;
      }
    }

    if (c == 'g') {
      if (const size_t len = matchGithubToken(input, i)) {
        out.text += "[REDACTED:GITHUB_TOKEN]";
        ++out.counts.github_token;
        i += len;
        continue;
      }
    }

    if (c == 'A') {
      if (const size_t len = matchAwsKey(input, i)) {
        out.text += "[REDACTED:AWS_KEY]";
        ++out.counts.aws_key;
        i += len;
        continue;
      }
      if (const size_t len = matchGoogleApiKey(input, i)) {
        out.text += "[REDACTED:GOOGLE_API_KEY]";
        ++out.counts.google_api_key;
        i += len;
        continue;
      }
    }

    if (c == 's' || c == 'p' || c == 'r') {
      if (const size_t len = matchApiKey(input, i)) {
        out.text += "[REDACTED:API_KEY]";
        ++out.counts.api_key;
        i += len;
        continue;
      }
    }

    if (isDigitAscii(c)) {
      if (const size_t len = matchCreditCard(input, i)) {
        out.text += "[REDACTED:CREDIT_CARD]";
        ++out.counts.credit_card;
        i += len;
        continue;
      }
    }

    out.text.push_back(c);
    ++i;
  }

  return out;
}

std::string escapeJson(std::string_view s) {
  std::string out;
  out.reserve(s.size() + 16);
  for (unsigned char uc : s) {
    switch (uc) {
      case '"': out += "\\\""; break;
      case '\\': out += "\\\\"; break;
      case '\b': out += "\\b"; break;
      case '\f': out += "\\f"; break;
      case '\n': out += "\\n"; break;
      case '\r': out += "\\r"; break;
      case '\t': out += "\\t"; break;
      default:
        if (uc < 0x20) {
          std::ostringstream hex;
          hex << "\\u" << std::hex << std::setw(4) << std::setfill('0') << static_cast<int>(uc);
          out += hex.str();
        } else {
          out.push_back(static_cast<char>(uc));
        }
        break;
    }
  }
  return out;
}

std::string countsToJson(const RedactionCounts& c) {
  std::ostringstream oss;
  oss << "{"
      << "\"jwt\":" << c.jwt << ","
      << "\"github_token\":" << c.github_token << ","
      << "\"aws_key\":" << c.aws_key << ","
      << "\"google_api_key\":" << c.google_api_key << ","
      << "\"api_key\":" << c.api_key << ","
      << "\"bearer\":" << c.bearer << ","
      << "\"auth_header\":" << c.auth_header << ","
      << "\"credit_card\":" << c.credit_card
      << "}";
  return oss.str();
}

int runSelfTest() {
  const std::string fakeJwt = std::string("eyJhbG") + "ciOiJIUzI1NiJ9.eyJzdWIiOiJ1c2VyMTIzIn0.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c";
  const std::string fakeGh = std::string("gh") + "p_ExampleToken1234567890AbCdEfGhIj";
  const std::string fakeAws = std::string("AKIA") + "1234567890EXAMPL";
  const std::string fakeGoogle = std::string("AIz") + "aSyD-ExampleKey_1234567890AbCdEfGhIj";
  const std::string fakeApi = std::string("sk-pr") + "oj-TestSecretKey1234567890abcd";
  const std::string fakeBearer = "Bearer tok_secret_example_987654";
  const std::string fakeHeader = "Authorization: Basic dXNlcjpzZWNyZXQ=\nCookie: sid=secret123; theme=dark";
  const std::string fakeCard = "4532 0151 1283 0366";

  const std::string benignText = "order=98765432101234 file=eyJ.min.js zeros=0000000000000000 badcard=4532015112830367";
  const std::string payload = fakeJwt + " | " + fakeGh + " | " + fakeAws + " | " + fakeGoogle + " | " +
                              fakeApi + " | " + fakeBearer + "\n" + fakeHeader + "\ncard=" + fakeCard + "\n" + benignText;

  const auto res = redactText(payload);
  if (res.counts.jwt != 1 || res.counts.github_token != 1 || res.counts.aws_key != 1 ||
      res.counts.google_api_key != 1 || res.counts.api_key != 1 || res.counts.bearer != 1 ||
      res.counts.auth_header != 2 || res.counts.credit_card != 1) {
    std::cerr << "[self-test] count mismatch: " << countsToJson(res.counts) << "\n";
    return 1;
  }

  for (const std::string& rawSecret : {fakeJwt, fakeGh, fakeAws, fakeGoogle, fakeApi, fakeCard,
                                       std::string("tok_secret_example_987654"),
                                       std::string("dXNlcjpzZWNyZXQ="),
                                       std::string("sid=secret123")}) {
    if (res.text.find(rawSecret) != std::string::npos) {
      std::cerr << "[self-test] secret leaked in redacted output: " << rawSecret << "\n";
      return 1;
    }
  }

  if (res.text.find(benignText) == std::string::npos) {
    std::cerr << "[self-test] benign text altered unexpectedly:\n" << res.text << "\n";
    return 1;
  }

  std::cout << "TabLens C++20 redactor self-test passed (total=" << res.counts.total()
            << ", counts=" << countsToJson(res.counts) << ").\n";
  return 0;
}

int runBenchmark(int targetMb) {
  const int safeMb = std::max(1, std::min(200, targetMb));
  const std::string block =
      std::string("<div class=\"card\"><span>User profile loaded</span>") +
      "<pre>Authorization: Basic dXNlcjpwYXNzMTIz\n" +
      "Bearer my_super_secret_access_token_value\n" +
      "jwt=eyJhbG" + "ciOiJIUzI1NiJ9.eyJ1c2VyIjoiZGV2In0.SigPart1234567890Abcdef\n" +
      "gh=gh" + "p_ExampleToken1234567890AbCdEfGhIj aws=AKIA" + "1234567890EXAMPL " +
      "key=sk_te" + "st_1234567890abcdefgh card=4532-0151-1283-0366</pre></div>\n";

  const size_t targetBytes = static_cast<size_t>(safeMb) * 1024ULL * 1024ULL;
  std::string corpus;
  corpus.reserve(targetBytes + block.size());
  while (corpus.size() < targetBytes) {
    corpus += block;
  }

  const auto t0 = std::chrono::steady_clock::now();
  const auto res = redactText(corpus);
  const auto t1 = std::chrono::steady_clock::now();

  const double elapsedSec = std::chrono::duration<double>(t1 - t0).count();
  const double actualMb = static_cast<double>(corpus.size()) / (1024.0 * 1024.0);
  const double mbPerSec = elapsedSec > 0.0 ? (actualMb / elapsedSec) : 0.0;

  std::cout << std::fixed << std::setprecision(2)
            << "{\"bytes\":" << corpus.size()
            << ",\"mb\":" << actualMb
            << ",\"elapsed_ms\":" << (elapsedSec * 1000.0)
            << ",\"throughput_mb_s\":" << mbPerSec
            << ",\"total_redacted\":" << res.counts.total() << "}\n";
  return 0;
}

}  // namespace tablens

int main(int argc, char* argv[]) {
  using namespace tablens;

  bool jsonMode = false;
  for (int i = 1; i < argc; ++i) {
    const std::string arg = argv[i];
    if (arg == "--self-test") {
      return runSelfTest();
    }
    if (arg == "--benchmark") {
      int mb = 5;
      if (i + 1 < argc) {
        mb = std::stoi(argv[++i]);
      }
      return runBenchmark(mb);
    }
    if (arg == "--json") {
      jsonMode = true;
    } else if (arg == "--help" || arg == "-h") {
      std::cout << "TabLens C++20 Linear Secret Redactor\n"
                << "Usage:\n"
                << "  tablens_redactor --self-test\n"
                << "  tablens_redactor --benchmark <mb>\n"
                << "  tablens_redactor [--json] < input.txt\n";
      return 0;
    }
  }

  std::string input((std::istreambuf_iterator<char>(std::cin)), std::istreambuf_iterator<char>());
  const auto res = redactText(input);
  if (jsonMode) {
    std::cout << "{\"redacted_text\":\"" << escapeJson(res.text)
              << "\",\"counts\":" << countsToJson(res.counts)
              << ",\"total\":" << res.counts.total() << "}\n";
  } else {
    std::cout << res.text;
  }
  return 0;
}
