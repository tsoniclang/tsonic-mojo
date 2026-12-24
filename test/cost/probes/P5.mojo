@inline(.never)
def f(a: Float64, b: Float64, c: Float64) -> Float64: return a * b + c
def main():
    var a = Float64(1) + Float64(2) ** Float64(-27)
    print(f(a, a, -(a * a)), "0 = no contraction")
