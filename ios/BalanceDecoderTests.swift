import XCTest
@testable import ICBalanceReader

final class BalanceDecoderTests: XCTestCase {
    func testLittleEndianBalance() {
        var block = Data(repeating: 0, count: 16)
        block[11] = 0xD2
        block[12] = 0x04
        XCTAssertEqual(BalanceViewController.decodeBalance(block), 1234)
    }

    func testZeroAndMaximum() {
        XCTAssertEqual(BalanceViewController.decodeBalance(Data(repeating: 0, count: 16)), 0)
        var block = Data(repeating: 0, count: 16)
        block[11] = 0xFF
        block[12] = 0xFF
        XCTAssertEqual(BalanceViewController.decodeBalance(block), 65535)
    }

    func testMalformedBlocksAreRejected() {
        XCTAssertNil(BalanceViewController.decodeBalance(Data()))
        XCTAssertNil(BalanceViewController.decodeBalance(Data(repeating: 0, count: 15)))
        XCTAssertNil(BalanceViewController.decodeBalance(Data(repeating: 0, count: 17)))
    }
}
