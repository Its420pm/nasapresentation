text = input()
n=0 
for i in range(len(text)):
    if text[i] == text[0]:
        n += 1
print(text[0], end=": ")
print(n)